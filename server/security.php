<?php
// Дополнительные функции безопасности

class Security {
    private $pdo;
    
    public function __construct($pdo) {
        $this->pdo = $pdo;
    }
    
    // Проверка пути на безопасность
    public function validatePath($path, $userFolder) {
        $realPath = realpath($path);
        $userRoot = realpath(__DIR__ . '/../files/' . $userFolder);
        
        if (!$realPath || strpos($realPath, $userRoot) !== 0) {
            return false;
        }
        
        return true;
    }
    
    // Защита от XSS
    public function cleanOutput($string) {
        return htmlspecialchars($string, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }
    
    // Генерация безопасного имени файла
    public function safeFilename($filename) {
        // Защита от null byte injection
        $filename = str_replace(chr(0), '', $filename);
        $filename = preg_replace('/[^a-zA-Z0-9._\-]/', '', $filename);
        $filename = substr($filename, 0, 255);
        return $filename;
    }
    
    // Проверка типа файла
    public function checkFileType($filePath, $allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'text/plain', 'application/pdf']) {
        if (!file_exists($filePath)) {
            return false;
        }
        
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $filePath);
        finfo_close($finfo);
        
        return in_array($mime, $allowedTypes, true);
    }
    
    // Логирование действий
    public function logAction($userId, $action, $details = '') {
        try {
            $stmt = $this->pdo->prepare("
                INSERT INTO security_logs (user_id, action, details, ip, user_agent, timestamp) 
                VALUES (?, ?, ?, ?, ?, NOW())
            ");
            
            $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
            $userAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';
            
            $stmt->execute([
                $userId,
                $action,
                $details,
                $ip,
                $userAgent
            ]);
        } catch (PDOException $e) {
            error_log('Security log error: ' . $e->getMessage());
        }
    }
}
?>