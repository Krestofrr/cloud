<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];

function get_recent_files($directory, $days = 7) {
    $recent = [];
    $cutoff = time() - ($days * 24 * 60 * 60);
    
    $files = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($directory, RecursiveDirectoryIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST
    );
    
    foreach ($files as $file) {
        if ($file->isFile() && $file->getMTime() > $cutoff) {
            $recent[] = [
                'path' => $file->getPathname(),
                'name' => $file->getFilename(),
                'size' => $file->getSize(),
                'modified' => date('Y-m-d H:i', $file->getMTime()),
                'extension' => strtolower(pathinfo($file->getFilename(), PATHINFO_EXTENSION))
            ];
        }
    }
    
    // Сортируем по дате изменения (новые сначала)
    usort($recent, function($a, $b) {
        return strtotime($b['modified']) - strtotime($a['modified']);
    });
    
    return array_slice($recent, 0, 50); // Ограничиваем 50 файлами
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

try {
    $recentFiles = get_recent_files($root);
    $used = get_dir_size($root);
    
    $formattedFiles = [];
    foreach ($recentFiles as $file) {
        // Получаем относительный путь
        $relativePath = str_replace($root . '/', '', $file['path']);
        
        $formattedFiles[] = [
            'name' => $file['name'],
            'type' => 'file',
            'size' => $file['size'],
            'modified' => $file['modified'],
            'extension' => $file['extension'],
            'path' => $relativePath
        ];
    }
    
    echo json_encode([
        'success' => true,
        'files' => $formattedFiles,
        'used' => $used,
        'total' => TOTAL_SPACE
    ]);
    
} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>