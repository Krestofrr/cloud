<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    header('HTTP/1.1 401 Unauthorized');
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$path = isset($_GET['path']) ? $_GET['path'] : '';
$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0) {
    header('HTTP/1.1 404 Not Found');
    exit;
}

if (is_file($full_path)) {
    header('Content-Description: File Transfer');
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . basename($full_path) . '"');
    header('Expires: 0');
    header('Cache-Control: must-revalidate');
    header('Pragma: public');
    header('Content-Length: ' . filesize($full_path));
    readfile($full_path);
    exit;
} else {
    header('HTTP/1.1 404 Not Found');
    exit;
}
?>