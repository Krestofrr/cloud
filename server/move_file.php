<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$source = isset($_GET['source']) ? $_GET['source'] : '';
$target = isset($_GET['target']) ? $_GET['target'] : '';

$full_source = realpath($root . '/' . $source);
$full_target = realpath($root . '/' . $target);

// Проверка безопасности
if (!$full_source || !$full_target || 
    strpos($full_source, realpath($root)) !== 0 || 
    strpos($full_target, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid path']);
    exit;
}

// Проверка на перемещение в саму себя или в свою подпапку
if (strpos($full_target . '/', $full_source . '/') === 0) {
    echo json_encode(['success' => false, 'message' => 'Нельзя переместить папку в саму себя или в свою подпапку']);
    exit;
}

// Формируем полный путь назначения с именем исходного файла/папки
$target_full = $full_target . '/' . basename($full_source);

// Проверка на существование объекта с таким именем в целевой папке
if (file_exists($target_full)) {
    echo json_encode(['success' => false, 'message' => 'Файл или папка с таким именем уже существует в целевой папке']);
    exit;
}

// Выполняем перемещение
if (rename($full_source, $target_full)) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'message' => 'Ошибка перемещения (недостаточно прав или другая причина)']);
}
?>