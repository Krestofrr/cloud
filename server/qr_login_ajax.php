<?php
session_start();
include 'config.php';

$token = $_GET['token'] ?? '';
if (empty($token)) {
    echo json_encode(['success' => false, 'message' => 'Token missing']);
    exit;
}

try {
    $stmt = $PDO->prepare("
        SELECT q.user_id, u.username, u.user_folder 
        FROM qr_sessions q 
        JOIN users u ON u.id = q.user_id 
        WHERE q.token = ? AND q.status = 'confirmed' AND q.expires_at > NOW()
    ");
    $stmt->execute([$token]);
    $data = $stmt->fetch();

    if ($data) {
        // Создаём сессию
        session_regenerate_id(true);
        $_SESSION['user_id'] = $data['user_id'];
        $_SESSION['username'] = $data['username'];
        $_SESSION['user_folder'] = $data['user_folder'];
        $_SESSION['login_time'] = time();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        $_SESSION['csrf_token_time'] = time();
        $_SESSION['auth_token'] = bin2hex(random_bytes(32));

        // Помечаем токен как использованный
        $PDO->prepare("UPDATE qr_sessions SET status = 'used' WHERE token = ?")->execute([$token]);

        // Обновляем last_login
        $PDO->prepare("UPDATE users SET last_login = NOW(), login_count = login_count + 1 WHERE id = ?")->execute([$data['user_id']]);

        // Логируем сессию
        $stmt = $PDO->prepare("INSERT INTO user_sessions (user_id, session_id, user_agent, ip_address, login_time) VALUES (?, ?, ?, ?, NOW())");
        $stmt->execute([$data['user_id'], session_id(), $_SERVER['HTTP_USER_AGENT'] ?? '', $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0']);

        $security->logAction($data['user_id'], 'QR_LOGIN_SUCCESS', 'Logged in via QR (ajax)');

        echo json_encode([
            'success' => true,
            'auth_token' => $_SESSION['auth_token']
        ]);
    } else {
        echo json_encode(['success' => false, 'message' => 'QR code expired or not confirmed']);
    }
} catch (PDOException $e) {
    error_log('QR login ajax error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}