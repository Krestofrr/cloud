<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$sessionId = $_GET['id'] ?? null;
if (!$sessionId || !is_numeric($sessionId)) {
    echo json_encode(['success' => false, 'message' => 'Invalid session ID']);
    exit;
}

try {
    // Не даём удалить собственную сессию
    $stmt = $PDO->prepare("SELECT session_id FROM user_sessions WHERE id = ? AND user_id = ?");
    $stmt->execute([$sessionId, $_SESSION['user_id']]);
    $session = $stmt->fetch();

    if ($session && $session['session_id'] !== session_id()) {
        $PDO->prepare("DELETE FROM user_sessions WHERE id = ? AND user_id = ?")->execute([$sessionId, $_SESSION['user_id']]);
        echo json_encode(['success' => true]);
    } else {
        echo json_encode(['success' => false, 'message' => 'Cannot delete current session']);
    }
} catch (PDOException $e) {
    error_log('Logout session error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>