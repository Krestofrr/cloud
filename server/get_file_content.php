<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$path = isset($_GET['path']) ? $_GET['path'] : '';
$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0 || is_dir($full_path)) {
    echo json_encode(['success' => false, 'message' => 'Invalid path']);
    exit;
}

$extension = strtolower(pathinfo($full_path, PATHINFO_EXTENSION));
$editable = ['txt', 'html', 'htm', 'css', 'js', 'json', 'xml', 'md', 'csv', 'php', 'py'];

if (!in_array($extension, $editable)) {
    echo json_encode(['success' => false, 'message' => 'File type not editable']);
    exit;
}

$content = file_get_contents($full_path);
if ($content === false) {
    echo json_encode(['success' => false, 'message' => 'Error reading file']);
    exit;
}

echo json_encode(['success' => true, 'content' => $content]);
?>