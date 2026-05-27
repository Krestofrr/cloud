<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$theme = $_POST['theme'] ?? 'auto';
$language = $_POST['language'] ?? 'ru';

try {
    $stmt = $PDO->prepare("UPDATE users SET theme = ? WHERE id = ?");
    $stmt->execute([$theme, $_SESSION['user_id']]);
    
    $_SESSION['theme'] = $theme;
    $_SESSION['language'] = $language;
    
    echo json_encode(['success' => true]);
} catch (PDOException $e) {
    error_log('Update settings error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>