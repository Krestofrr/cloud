<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

// Валидация и санитизация user_id
$user_id = (int)$_SESSION['user_id'];
if ($user_id <= 0) {
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'Invalid user ID']);
    exit;
}

try {
    // Используем подготовленный запрос для безопасности
    $stmt = $PDO->prepare("SELECT id, username, email, theme, user_photo, user_folder, last_login FROM users WHERE id = ? AND verified = 1");
    $stmt->execute([$user_id]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($user) {
        // Очищаем выходные данные от XSS
        $user['username'] = $security->cleanOutput($user['username']);
        $user['email'] = $security->cleanOutput($user['email']);
        
        header('Content-Type: application/json');
        echo json_encode([
            'success' => true, 
            'name' => $user['username'], 
            'email' => $user['email'], 
            'theme' => $user['theme'], 
            'photo' => $user['user_photo'],
            'folder' => $user['user_folder'],
            'last_login' => $user['last_login']
        ]);
        
        // Логируем действие
        $security->logAction($user_id, 'GET_USER_INFO', 'User requested account information');
    } else {
        header('Content-Type: application/json');
        echo json_encode(['success' => false, 'message' => 'User not found or not verified']);
    }
} catch (PDOException $e) {
    error_log('Get user error: ' . $e->getMessage());
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>