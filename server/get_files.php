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
$search = isset($_GET['search']) ? strtolower($_GET['search']) : '';
$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0) {
    echo json_encode(['error' => 'Invalid path']);
    exit;
}

function calculateFolderSize($path) {
    $size = 0;
    $count = 0;
    
    if (!is_dir($path)) {
        return ['size' => 0, 'count' => 0];
    }
    
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($path, RecursiveDirectoryIterator::SKIP_DOTS),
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

function get_dir_info($directory) {
    $size = 0;
    $count = 0;
    $files = scandir($directory);
    foreach ($files as $file) {
        if ($file != '.' && $file != '..') {
            $p = $directory . '/' . $file;
            if (is_dir($p)) {
                $sub_info = get_dir_info($p);
                $size += $sub_info['size'];
                $count += $sub_info['count'];
            } else {
                $size += filesize($p);
                $count++;
            }
        }
    }
    return ['size' => $size, 'count' => $count];
}

$used = get_dir_info($root)['size'];
$current_folder_info = calculateFolderSize($full_path);
$items = [];

if (is_dir($full_path)) {
    $files = scandir($full_path);
    foreach ($files as $file) {
        if ($file != '.' && $file != '..' && ($search === '' || strpos(strtolower($file), $search) !== false)) {
            $p = $full_path . '/' . $file;
            $type = is_dir($p) ? 'folder' : 'file';
            
            if ($type === 'folder') {
                $folder_info = calculateFolderSize($p);
                $size = $folder_info['size'];
                $file_count = $folder_info['count'];
            } else {
                $size = filesize($p);
                $file_count = null;
            }
            
            $modified = date('Y-m-d H:i', filemtime($p));
            $extension = $type === 'file' ? strtolower(pathinfo($file, PATHINFO_EXTENSION)) : '';
            
            $items[] = [
                'name' => $file, 
                'type' => $type, 
                'size' => $size, 
                'modified' => $modified, 
                'extension' => $extension,
                'file_count' => $file_count
            ];
        }
    }
}

echo json_encode([
    'files' => $items, 
    'used' => $used, 
    'total' => TOTAL_SPACE,
    'folder_info' => $current_folder_info
]);
?>