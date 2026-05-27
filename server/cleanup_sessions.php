<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

try {
    // Удаляем сессии старше 7 дней
    $stmt = $PDO->prepare("
        DELETE FROM user_sessions 
        WHERE last_activity < DATE_SUB(NOW(), INTERVAL 7 DAY)
        AND user_id = ?
    ");
    $stmt->execute([$_SESSION['user_id']]);
    
    // Удаляем логи старше 30 дней
    $stmt = $PDO->prepare("
        DELETE FROM security_logs 
        WHERE timestamp < DATE_SUB(NOW(), INTERVAL 30 DAY)
        AND user_id = ?
    ");
    $stmt->execute([$_SESSION['user_id']]);
    
    echo json_encode(['success' => true, 'message' => 'Old sessions cleaned up']);
} catch (PDOException $e) {
    error_log('Cleanup sessions error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>