<?php
session_start();
include 'config.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Unauthorized']);
    exit;
}

try {
    $current_session_id = session_id();
    // Удаляем устаревшие сессии (старше 30 дней)
    $PDO->prepare("DELETE FROM user_sessions WHERE last_activity < DATE_SUB(NOW(), INTERVAL 30 DAY)")->execute();

    $stmt = $PDO->prepare("
        SELECT id, session_id, user_agent, ip_address, login_time, last_activity 
        FROM user_sessions 
        WHERE user_id = ? AND last_activity > DATE_SUB(NOW(), INTERVAL 30 DAY)
        ORDER BY last_activity DESC
    ");
    $stmt->execute([$_SESSION['user_id']]);
    $sessions = $stmt->fetchAll();

    $result = [];
    foreach ($sessions as $session) {
        $device = 'desktop';
        $browser = 'Unknown';
        $ua = $session['user_agent'];
        if (stripos($ua, 'mobile') !== false) $device = 'mobile';
        elseif (stripos($ua, 'tablet') !== false) $device = 'tablet';
        if (preg_match('/(Firefox|Chrome|Safari|Opera|Edge)\/([0-9.]+)/', $ua, $m)) {
            $browser = $m[1] . ' ' . $m[2];
        }
        $result[] = [
            'id' => $session['id'],
            'session_id' => $session['session_id'],
            'device' => $device,
            'browser' => $browser,
            'location' => $session['ip_address'],
            'time' => date('Y-m-d H:i', strtotime($session['last_activity'])),
            'is_current' => $session['session_id'] === $current_session_id
        ];
    }

    echo json_encode(['success' => true, 'sessions' => $result]);
} catch (PDOException $e) {
    error_log('Get sessions error: ' . $e->getMessage());
    echo json_encode(['success' => false, 'message' => 'Database error']);
}
?>