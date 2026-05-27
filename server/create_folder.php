<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

$root = __DIR__ . '/../files/' . $_SESSION['user_folder'];
$path = isset($_GET['path']) ? $_GET['path'] : '';
$name = isset($_GET['name']) ? trim($_GET['name']) : '';

// Фильтрация: разрешаем любые буквы (включая русские), цифры, пробелы, дефисы, подчёркивания, точки
$name = preg_replace('/[^\p{L}0-9 _.-]/u', '', $name);
if ($name === '') {
    echo json_encode(['success' => false, 'message' => 'Некорректное имя папки']);
    exit;
}

$full_path = realpath($root . '/' . $path);

if (!$full_path || strpos($full_path, realpath($root)) !== 0) {
    echo json_encode(['success' => false, 'message' => 'Invalid path']);
    exit;
}

$target = $full_path . '/' . $name;
if (!file_exists($target)) {
    if (mkdir($target, 0777)) {
        echo json_encode(['success' => true]);
    } else {
        echo json_encode(['success' => false, 'message' => 'Ошибка создания']);
    }
} else {
    echo json_encode(['success' => false, 'message' => 'Уже существует']);
}
?>