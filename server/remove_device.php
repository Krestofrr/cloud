<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$deviceId = $_GET['id'] ?? null;
if (!$deviceId || !is_numeric($deviceId)) {
    echo json_encode(['success' => false, 'message' => 'Invalid device ID']);
    exit;
}

try {
    // Не удаляем текущую сессию
    $stmt = $PDO->prepare("SELECT session_id FROM user_sessions WHERE id = ? AND user_id = ?");
    $stmt->execute([$deviceId, $_SESSION['user_id']]);
    $session = $stmt->fetch();
    if ($session && $session['session_id'] === session_id()) {
        echo json_encode(['success' => false, 'message' => 'Cannot remove current device session']);
        exit;
    }

    $PDO->prepare("DELETE FROM user_sessions WHERE id = ? AND user_id = ?")->execute([$deviceId, $_SESSION['user_id']]);
    echo json_encode(['success' => true]);
} catch (PDOException $e) {
    error_log('Remove device error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>