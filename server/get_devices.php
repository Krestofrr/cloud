<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

try {
    $stmt = $PDO->prepare("
        SELECT id, user_agent, ip_address, last_activity 
        FROM user_sessions 
        WHERE user_id = ? AND last_activity > DATE_SUB(NOW(), INTERVAL 30 DAY)
        ORDER BY last_activity DESC
    ");
    $stmt->execute([$_SESSION['user_id']]);
    $sessions = $stmt->fetchAll();

    $devices = [];
    foreach ($sessions as $s) {
        $type = 'desktop';
        $name = 'Unknown Device';
        $ua = $s['user_agent'];
        if (stripos($ua, 'mobile') !== false) $type = 'mobile';
        elseif (stripos($ua, 'tablet') !== false) $type = 'tablet';
        if (preg_match('/\((.*?)\)/', $ua, $m)) $name = $m[1];
        $devices[] = [
            'id' => $s['id'],
            'type' => $type,
            'name' => $name,
            'browser' => preg_match('/(Firefox|Chrome|Safari|Opera|Edge)\/([0-9.]+)/', $ua, $b) ? $b[1] . ' ' . $b[2] : 'Unknown',
            'lastActive' => date('Y-m-d H:i', strtotime($s['last_activity']))
        ];
    }

    echo json_encode(['success' => true, 'devices' => $devices]);
} catch (PDOException $e) {
    error_log('Get devices error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>