<?php
session_start();

// Базовые константы
define('DB_HOST', 'localhost');
define('DB_USER', 'ltenerife_tellur');
define('DB_PASS', 'kum7$@%SHQA');
define('DB_NAME', 'ltenerife_tellur');
define('TOTAL_SPACE', 5 * 1024 * 1024 * 1024); // 5GB
define('MAX_FILE_SIZE', 200 * 1024 * 1024); // 200MB
define('EMAIL_FROM', 'no-reply@tellur.space');

// Настройки безопасности
define('SESSION_TIMEOUT', 3600); // 1 час
define('MAX_LOGIN_ATTEMPTS', 5);
define('CSRF_TOKEN_LIFETIME', 3600);

// Проверка сессии на истечение времени
if (isset($_SESSION['last_activity']) && (time() - $_SESSION['last_activity'] > SESSION_TIMEOUT)) {
    session_unset();
    session_destroy();
    session_start(); // Начинаем новую сессию
}
$_SESSION['last_activity'] = time();

// Regenerate session ID каждые 5 минут для предотвращения фиксации сессии
if (!isset($_SESSION['regenerated']) || time() - $_SESSION['regenerated'] > 300) {
    session_regenerate_id(true);
    $_SESSION['regenerated'] = time();
}

// HTTPS проверка (если доступно)
if (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    ini_set('session.cookie_secure', 1);
}
ini_set('session.cookie_httponly', 1);
ini_set('session.cookie_samesite', 'Strict');
ini_set('session.use_strict_mode', 1);

// Заголовки безопасности
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('X-XSS-Protection: 1; mode=block');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Strict-Transport-Security: max-age=31536000; includeSubDomains; preload');
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self';");

try {
    $PDO = new PDO(
        "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=utf8mb4",
        DB_USER,
        DB_PASS,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
        ]
    );
} catch (PDOException $e) {
    error_log('Database connection failed: ' . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'Database connection failed']);
    exit;
}

// Автозагрузка классов безопасности
spl_autoload_register(function ($class) {
    $file = __DIR__ . '/' . $class . '.php';
    if (file_exists($file)) {
        require_once $file;
    }
});

// Инициализация класса безопасности
require_once __DIR__ . '/security.php';
$security = new Security($PDO);
?>