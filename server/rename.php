<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true);
$old_name = $data['old_name'] ?? '';
$new_name = $data['new_name'] ?? '';
$path = $data['path'] ?? '';

if (empty($old_name) || empty($new_name)) {
    echo json_encode(['success' => false, 'message' => 'Invalid parameters']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$current_path = $path ? $root . '/' . $path : $root;

$old_path = $current_path . '/' . $old_name;
$new_path = $current_path . '/' . $new_name;

// Проверка безопасности
if (!file_exists($old_path) || !is_writable($current_path)) {
    echo json_encode(['success' => false, 'message' => 'File not found or no permissions']);
    exit;
}

// Проверка на существование нового имени
if (file_exists($new_path)) {
    echo json_encode(['success' => false, 'message' => 'File with this name already exists']);
    exit;
}

// Безопасное имя файла
$new_name = preg_replace('/[^\w\.\-]/', '', $new_name);
$new_name = substr($new_name, 0, 255);

// Переименование
if (rename($old_path, $new_path)) {
    // Логирование
    if (class_exists('Security')) {
        $security = new Security($PDO);
        $security->logAction(
            $_SESSION['user_id'],
            'FILE_RENAMED',
            "Renamed {$old_name} to {$new_name} in {$path}"
        );
    }
    
    echo json_encode(['success' => true, 'new_name' => $new_name]);
} else {
    echo json_encode(['success' => false, 'message' => 'Rename failed']);
}
?>