<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$source = isset($_GET['source']) ? $_GET['source'] : '';
$target = isset($_GET['target']) ? trim($_GET['target']) : '';

// Используем только имя файла/папки, игнорируем возможный путь
$target = basename($target);
// Фильтрация нового имени
$target = preg_replace('/[^\p{L}0-9 _.-]/u', '', $target);
if ($target === '') {
    echo json_encode(['success' => false, 'message' => 'Некорректное имя']);
    exit;
}

$full_source = realpath($root . '/' . $source);
if (!$full_source || strpos($full_source, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid source path']);
    exit;
}

// Новый путь: та же директория, новое имя
$full_target = dirname($full_source) . '/' . $target;

// Проверяем, что итоговый путь не выходит за root
$resolved_target = realpath(dirname($full_target));
if (!$resolved_target || strpos($resolved_target, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid target path']);
    exit;
}

if (file_exists($full_target)) {
    echo json_encode(['success' => false, 'message' => 'Target already exists']);
    exit;
}

if (rename($full_source, $full_target)) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'message' => 'Ошибка переименования']);
}
?>