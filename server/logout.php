<?php
// server/logout.php
session_start();
include 'config.php';

if (isset($_SESSION['user_id']) && isset($PDO)) {
    try {
        // Удаляем текущую сессию из базы данных
        $stmt = $PDO->prepare("DELETE FROM user_sessions WHERE user_id = ? AND session_id = ?");
        $stmt->execute([$_SESSION['user_id'], session_id()]);
    } catch (PDOException $e) {
        error_log('Logout session delete error: ' . $e->getMessage());
    }
}

// Уничтожаем сессию и очищаем куки
$_SESSION = [];
if (ini_get("session.use_cookies")) {
    $params = session_get_cookie_params();
    setcookie(session_name(), '', time() - 42000,
        $params["path"], $params["domain"],
        $params["secure"], $params["httponly"]
    );
}
session_destroy();

// Очищаем все куки, установленные приложением
if (isset($_SERVER['HTTP_COOKIE'])) {
    $cookies = explode(';', $_SERVER['HTTP_COOKIE']);
    foreach ($cookies as $cookie) {
        $parts = explode('=', $cookie);
        $name = trim($parts[0]);
        setcookie($name, '', time() - 3600, '/');
    }
}

header('Location: ../auth.html');
exit;
?>