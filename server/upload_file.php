<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$path = isset($_POST['path']) ? $_POST['path'] : '';
$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid path']);
    exit;
}

function get_dir_size($directory) {
    $size = 0;
    $files = scandir($directory);
    foreach ($files as $file) {
        if ($file != '.' && $file != '..') {
            $p = $directory . '/' . $file;
            if (is_dir($p)) {
                $size += get_dir_size($p);
            } else {
                $size += filesize($p);
            }
        }
    }
    return $size;
}

if (isset($_FILES['file'])) {
    $file = $_FILES['file'];
    if ($file['error'] === 0 && $file['size'] <= MAX_FILE_SIZE) {
        $used = get_dir_size($root);
        if ($used + $file['size'] > TOTAL_SPACE) {
            echo json_encode(['success' => false, 'message' => 'Недостаточно места']);
            exit;
        }

        $relativePath = $_POST['relativePath'] ?? '';
        $targetDir = $full_path;
        if ($relativePath) {
            $parts = explode('/', dirname($relativePath));
            foreach ($parts as $part) {
                if ($part) {
                    $targetDir .= '/' . $part;
                    if (!is_dir($targetDir)) {
                        mkdir($targetDir, 0777, true);
                    }
                }
            }
        }

        $target = $targetDir . '/' . basename($file['name']);
        if (move_uploaded_file($file['tmp_name'], $target)) {
            echo json_encode(['success' => true]);
        } else {
            echo json_encode(['success' => false, 'message' => 'Ошибка загрузки']);
        }
    } else {
        echo json_encode(['success' => false, 'message' => 'Файл слишком большой или ошибка']);
    }
}
?>