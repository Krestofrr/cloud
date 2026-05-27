<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

if (!isset($_FILES['avatar']) || $_FILES['avatar']['error'] !== UPLOAD_ERR_OK) {
    echo json_encode(['success' => false, 'message' => 'No file uploaded or upload error']);
    exit;
}

$file = $_FILES['avatar'];
if ($file['size'] > 2 * 1024 * 1024) {
    echo json_encode(['success' => false, 'message' => 'File too large (max 2MB)']);
    exit;
}

$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mime = finfo_file($finfo, $file['tmp_name']);
finfo_close($finfo);
$allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
if (!in_array($mime, $allowed)) {
    echo json_encode(['success' => false, 'message' => 'Invalid image format']);
    exit;
}

$ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
$encrypted_name = md5($_SESSION['user_id'] . '_' . time() . '_' . $file['name']) . '.' . $ext;
$target_dir = __DIR__ . '/../images/users/';
if (!is_dir($target_dir)) {
    mkdir($target_dir, 0777, true);
}
$target = $target_dir . $encrypted_name;

if (move_uploaded_file($file['tmp_name'], $target)) {
    $photo_path = 'images/users/' . $encrypted_name;

    // Удаляем старое фото
    $stmt = $PDO->prepare("SELECT user_photo FROM users WHERE id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    $old = $stmt->fetch();
    if ($old && $old['user_photo']) {
        $oldPath = __DIR__ . '/../' . $old['user_photo'];
        if (file_exists($oldPath)) {
            unlink($oldPath);
        }
    }

    $stmt = $PDO->prepare("UPDATE users SET user_photo = ? WHERE id = ?");
    $stmt->execute([$photo_path, $_SESSION['user_id']]);

    echo json_encode(['success' => true, 'photo' => $photo_path]);
} else {
    echo json_encode(['success' => false, 'message' => 'Failed to move uploaded file']);
}
?>