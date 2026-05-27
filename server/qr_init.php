<?php
session_start();
include 'config.php';

// Генерация уникального токена и сохранение QR-сессии (без авторизации)
$token = bin2hex(random_bytes(32));
$expires_at = date('Y-m-d H:i:s', strtotime('+5 minutes'));

try {

    $stmt = $PDO->prepare("INSERT INTO qr_sessions (token, expires_at) VALUES (?, ?)");
    $stmt->execute([$token, $expires_at]);

    echo json_encode(['success' => true, 'token' => $token]);
} catch (PDOException $e) {
    error_log('QR init error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}