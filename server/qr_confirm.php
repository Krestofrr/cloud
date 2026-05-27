<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

// CSRF проверка
if (empty($_POST['csrf_token']) || !hash_equals($_SESSION['csrf_token'] ?? '', $_POST['csrf_token'])) {
    echo json_encode(['success' => false, 'message' => 'Invalid CSRF token']);
    exit;
}

$token = $_POST['token'] ?? '';
if (empty($token)) {
    echo json_encode(['success' => false, 'message' => 'Token missing']);
    exit;
}

try {
    $stmt = $PDO->prepare("SELECT id, status, expires_at FROM qr_sessions WHERE token = ?");
    $stmt->execute([$token]);
    $qrSession = $stmt->fetch();

    if (!$qrSession) {
        echo json_encode(['success' => false, 'message' => 'Invalid QR code']);
        exit;
    }

    if ($qrSession['status'] !== 'pending') {
        echo json_encode(['success' => false, 'message' => 'QR code already used or expired']);
        exit;
    }

    if (strtotime($qrSession['expires_at']) < time()) {
        $PDO->prepare("UPDATE qr_sessions SET status = 'expired' WHERE id = ?")->execute([$qrSession['id']]);
        echo json_encode(['success' => false, 'message' => 'QR code expired']);
        exit;
    }

    // Подтверждаем сессию
    $stmt = $PDO->prepare("UPDATE qr_sessions SET status = 'confirmed', user_id = ?, confirmed_at = NOW() WHERE id = ? AND status = 'pending'");
    $stmt->execute([$_SESSION['user_id'], $qrSession['id']]);

    if ($stmt->rowCount() > 0) {
        $security->logAction($_SESSION['user_id'], 'QR_LOGIN_CONFIRM', 'Confirmed QR login for token ' . $token);
        echo json_encode(['success' => true, 'message' => 'Login confirmed']);
    } else {
        echo json_encode(['success' => false, 'message' => 'Failed to confirm']);
    }
} catch (PDOException $e) {
    error_log('QR confirm error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}