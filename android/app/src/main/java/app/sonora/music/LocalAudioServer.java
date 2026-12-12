package app.sonora.music;

import android.os.Environment;
import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Minimal loopback-only (127.0.0.1) HTTP server serving downloaded audio files
 * from Downloads/Sonora/ with full HTTP Range (206 Partial Content) support.
 */
public class LocalAudioServer {
    private ServerSocket serverSocket;
    private Thread serverThread;
    private volatile boolean running = false;
    private int port = 0;

    public synchronized void start() {
        if (running) return;
        try {
            serverSocket = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
            port = serverSocket.getLocalPort();
            running = true;
            serverThread = new Thread(this::acceptLoop, "Sonora-LocalAudioServer");
            serverThread.setDaemon(true);
            serverThread.start();
        } catch (Exception ignored) {
            running = false;
        }
    }

    public synchronized void stop() {
        running = false;
        try {
            if (serverSocket != null) {
                serverSocket.close();
                serverSocket = null;
            }
        } catch (Exception ignored) {
        }
        port = 0;
    }

    public File resolveFile(String fileName, String folderName) {
        if (fileName == null || fileName.isEmpty()) return null;
        try {
            File baseDir = new File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                "Sonora"
            );
            String baseCanonical = baseDir.getCanonicalPath();
            File target = (folderName != null && !folderName.isEmpty())
                ? new File(new File(baseDir, folderName), fileName)
                : new File(baseDir, fileName);
            String targetCanonical = target.getCanonicalPath();
            if (!targetCanonical.startsWith(baseCanonical + File.separator)) return null;
            if (target.exists() && target.isFile() && target.length() > 0) return target;
        } catch (Exception ignored) {
        }
        return null;
    }

    public String getUrlForFile(String fileName, String folderName) {
        File f = resolveFile(fileName, folderName);
        if (f == null || !running || port <= 0) return "";
        try {
            String ef = URLEncoder.encode(fileName, "UTF-8");
            String ed = URLEncoder.encode(folderName == null ? "" : folderName, "UTF-8");
            return "http://127.0.0.1:" + port + "/audio?file=" + ef + "&folder=" + ed;
        } catch (Exception e) {
            return "";
        }
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket socket = serverSocket.accept();
                Thread t = new Thread(() -> handleClient(socket), "Sonora-LocalAudioConn");
                t.setDaemon(true);
                t.start();
            } catch (Exception e) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(10000);
            BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
            String requestLine = in.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String rangeHeader = null;
            String line;
            while ((line = in.readLine()) != null && !line.isEmpty()) {
                if (line.regionMatches(true, 0, "Range:", 0, 6)) {
                    rangeHeader = line.substring(6).trim();
                }
            }

            String[] parts = requestLine.split(" ");
            if (parts.length < 2 || !parts[1].startsWith("/audio")) {
                sendSimple(s.getOutputStream(), "404 Not Found", "Not found");
                return;
            }

            Map<String, String> query = parseQuery(parts[1]);
            String fileName = query.getOrDefault("file", "");
            String folderName = query.getOrDefault("folder", "");
            File file = resolveFile(fileName, folderName);
            if (file == null) {
                sendSimple(s.getOutputStream(), "404 Not Found", "File not found");
                return;
            }

            long totalLen = file.length();
            long start = 0;
            long end = totalLen - 1;
            boolean isPartial = false;

            if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                try {
                    String rangeSpec = rangeHeader.substring(6).split(",")[0].trim();
                    String[] bounds = rangeSpec.split("-", -1);
                    if (bounds.length >= 2 && bounds[0].isEmpty() && !bounds[1].isEmpty()) {
                        // Suffix range: bytes=-N
                        long suffixLen = Long.parseLong(bounds[1].trim());
                        start = Math.max(0, totalLen - suffixLen);
                        end = totalLen - 1;
                    } else {
                        if (bounds.length >= 1 && !bounds[0].trim().isEmpty()) {
                            start = Long.parseLong(bounds[0].trim());
                        }
                        if (bounds.length >= 2 && !bounds[1].trim().isEmpty()) {
                            end = Long.parseLong(bounds[1].trim());
                        }
                    }
                    if (start < 0) start = 0;
                    if (end >= totalLen) end = totalLen - 1;
                    if (start > end) {
                        sendSimple(s.getOutputStream(), "416 Range Not Satisfiable", "");
                        return;
                    }
                    isPartial = true;
                } catch (NumberFormatException ignored) {
                    start = 0;
                    end = totalLen - 1;
                    isPartial = false;
                }
            }

            long contentLen = (end - start) + 1;
            String mime = fileName.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : "audio/mp4";

            OutputStream out = new BufferedOutputStream(s.getOutputStream());
            StringBuilder hdr = new StringBuilder();
            hdr.append(isPartial ? "HTTP/1.1 206 Partial Content\r\n" : "HTTP/1.1 200 OK\r\n");
            hdr.append("Content-Type: ").append(mime).append("\r\n");
            hdr.append("Accept-Ranges: bytes\r\n");
            hdr.append("Content-Length: ").append(contentLen).append("\r\n");
            if (isPartial) {
                hdr.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(totalLen).append("\r\n");
            }
            hdr.append("Access-Control-Allow-Origin: *\r\n");
            hdr.append("Connection: close\r\n\r\n");
            out.write(hdr.toString().getBytes(StandardCharsets.UTF_8));

            try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
                raf.seek(start);
                byte[] buf = new byte[16384];
                long remaining = contentLen;
                while (remaining > 0) {
                    int toRead = (int) Math.min(buf.length, remaining);
                    int read = raf.read(buf, 0, toRead);
                    if (read == -1) break;
                    out.write(buf, 0, read);
                    remaining -= read;
                }
            }
            out.flush();
        } catch (Exception ignored) {
        }
    }

    private void sendSimple(OutputStream rawOut, String status, String body) {
        try {
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            String resp = "HTTP/1.1 " + status + "\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n";
            rawOut.write(resp.getBytes(StandardCharsets.UTF_8));
            rawOut.write(b);
            rawOut.flush();
        } catch (Exception ignored) {
        }
    }

    private Map<String, String> parseQuery(String target) {
        Map<String, String> map = new HashMap<>();
        int qIdx = target.indexOf('?');
        if (qIdx < 0) return map;
        String qs = target.substring(qIdx + 1);
        for (String pair : qs.split("&")) {
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            try {
                String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                String v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                map.put(k, v);
            } catch (Exception ignored) {
            }
        }
        return map;
    }
}
