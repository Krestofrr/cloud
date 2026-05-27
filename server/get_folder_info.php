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

function calculateFolderInfo($directory) {
    $size = 0;
    $count = 0;
    
    if (!is_dir($directory)) {
        return ['size' => 0, 'count' => 0];
    }
    
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($directory, RecursiveDirectoryIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST
    );
    
    foreach ($iterator as $file) {
        if ($file->isFile()) {
            $size += $file->getSize();
            $count++;
        }
    }
    
    return ['size' => $size, 'count' => $count];
}

$info = calculateFolderInfo($full_path);

echo json_encode([
    'success' => true,
    'total_size' => $info['size'],
    'file_count' => $info['count']
]);
?>