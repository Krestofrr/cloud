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

if (!$full_path || strpos($full_path, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid path']);
    exit;
}

if (is_dir($full_path)) {
    function rmdir_recursive($dir) {
        foreach (scandir($dir) as $file) {
            if ('.' !== $file && '..' !== $file) {
                $p = "$dir/$file";
                is_dir($p) ? rmdir_recursive($p) : unlink($p);
            }
        }
        return rmdir($dir);
    }
    $success = rmdir_recursive($full_path);
} else {
    $success = unlink($full_path);
}

if ($success) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'message' => 'Ошибка удаления']);
}
?>