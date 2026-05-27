<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

try {
    $stmt = $PDO->prepare("SELECT user_photo FROM users WHERE id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch();

    if ($user && $user['user_photo']) {
        $filePath = __DIR__ . '/../' . $user['user_photo'];
        if (file_exists($filePath)) {
            unlink($filePath);
        }
    }

    $stmt = $PDO->prepare("UPDATE users SET user_photo = NULL WHERE id = ?");
    $stmt->execute([$_SESSION['user_id']]);

    echo json_encode(['success' => true]);
} catch (PDOException $e) {
    error_log('Delete avatar error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>