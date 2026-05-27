<?php
session_start();
include 'config.php';

$token = $_GET['token'] ?? '';
if (empty($token)) {
    echo json_encode(['success' => false, 'status' => 'invalid']);
    exit;
}

try {
    $stmt = $PDO->prepare("SELECT id, user_id, status, expires_at FROM qr_sessions WHERE token = ?");
    $stmt->execute([$token]);
    $session = $stmt->fetch();

    if (!$session) {
        echo json_encode(['success' => false, 'status' => 'not_found']);
        exit;
    }

    // Проверка истечения
    if (strtotime($session['expires_at']) < time()) {
        $PDO->prepare("UPDATE qr_sessions SET status = 'expired' WHERE id = ?")->execute([$session['id']]);
        echo json_encode(['success' => true, 'status' => 'expired']);
        exit;
    }

    if ($session['status'] === 'confirmed' && $session['user_id']) {
        echo json_encode([
            'success' => true,
            'status' => 'confirmed',
            'user_id' => $session['user_id']
        ]);
        exit;
    }

    echo json_encode(['success' => true, 'status' => $session['status']]);
} catch (PDOException $e) {
    error_log('QR status error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'status' => 'error']);
}