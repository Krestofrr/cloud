<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$path = isset($_GET['path']) ? $_GET['path'] : '';
$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0 || is_dir($full_path)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid path']);
    exit;
}

if (file_exists($full_path)) {
    $mime = mime_content_type($full_path);
    header('Content-Type: ' . $mime);
    readfile($full_path);
} else {
    http_response_code(404);
    echo json_encode(['error' => 'File not found']);
}
?>