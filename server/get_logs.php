<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

try {
    $stmt = $PDO->prepare("
        SELECT action, details, ip_address, created_at 
        FROM security_logs 
        WHERE user_id = ? 
        ORDER BY created_at DESC 
        LIMIT 50
    ");
    $stmt->execute([$_SESSION['user_id']]);
    $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $result = [];
    foreach ($logs as $log) {
        $type = 'info';
        if (stripos($log['action'], 'login') !== false) $type = 'login';
        if (stripos($log['action'], 'logout') !== false) $type = 'logout';
        if (stripos($log['action'], 'error') !== false) $type = 'error';
        
        $result[] = [
            'time' => date('Y-m-d H:i', strtotime($log['created_at'])),
            'action' => $log['action'],
            'details' => $log['details'],
            'ip' => $log['ip_address'],
            'type' => $type
        ];
    }
    
    echo json_encode(['success' => true, 'logs' => $result]);
} catch (PDOException $e) {
    error_log('Get logs error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>