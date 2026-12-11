package com.library;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.Base64;
import javax.net.ssl.SSLSocketFactory;

/** SMTP over TLS, or a local development outbox when SMTP is not configured. */
final class AccountMail {
    private AccountMail() {}
    static void send(Path directory, String email, String subject, String body) throws IOException {
        String host = System.getenv("SMTP_HOST");
        if (host == null || host.isBlank()) {
            Path outbox = directory.resolve("outbox"); Files.createDirectories(outbox);
            Path message = Files.createTempFile(outbox, "mail-", ".txt");
            Files.writeString(message, "To: " + email + "\nSubject: " + subject + "\n\n" + body, StandardCharsets.UTF_8);
            System.out.println("Development email saved in " + message.toAbsolutePath()); return;
        }
        String from = System.getenv("SMTP_FROM");
        if (from == null || !from.matches("[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+")) throw new IOException("Configure SMTP_FROM");
        int port = Integer.parseInt(System.getenv().getOrDefault("SMTP_PORT", "465"));
        try (var socket = (javax.net.ssl.SSLSocket) SSLSocketFactory.getDefault().createSocket()) {
            socket.connect(new java.net.InetSocketAddress(host, port), 10000); socket.setSoTimeout(10000);
            var parameters = socket.getSSLParameters(); parameters.setEndpointIdentificationAlgorithm("HTTPS"); socket.setSSLParameters(parameters); socket.startHandshake();
            var reader = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
            var writer = new BufferedWriter(new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8));
            expect(reader, 220); command(writer, reader, "EHLO localhost", 250);
            String user = System.getenv("SMTP_USER");
            if (user != null && !user.isBlank()) {
                String password = System.getenv("SMTP_PASSWORD"); if (password == null) throw new IOException("Configure SMTP_PASSWORD");
                command(writer, reader, "AUTH LOGIN", 334);
                command(writer, reader, Base64.getEncoder().encodeToString(user.getBytes(StandardCharsets.UTF_8)), 334);
                command(writer, reader, Base64.getEncoder().encodeToString(password.getBytes(StandardCharsets.UTF_8)), 235);
            }
            command(writer, reader, "MAIL FROM:<" + from + ">", 250); command(writer, reader, "RCPT TO:<" + email + ">", 250); command(writer, reader, "DATA", 354);
            writer.write("From: " + from + "\r\nTo: " + email + "\r\nSubject: " + subject + "\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n"
                + body.replace("\r", "").replace("\n.", "\n..").replace("\n", "\r\n") + "\r\n.\r\n"); writer.flush(); expect(reader, 250); command(writer, reader, "QUIT", 221);
        }
    }
    private static void command(BufferedWriter writer, BufferedReader reader, String command, int status) throws IOException { writer.write(command + "\r\n"); writer.flush(); expect(reader, status); }
    private static void expect(BufferedReader reader, int status) throws IOException {
        String line;
        do { line = reader.readLine(); if (line == null || !line.startsWith(Integer.toString(status))) throw new IOException("SMTP delivery failed"); } while (line.length() > 3 && line.charAt(3) == '-');
    }
}
