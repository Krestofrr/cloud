<?php
session_start();
include 'config.php';

// Генерируем CSRF токен
if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    $_SESSION['csrf_token_time'] = time();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Валидация CSRF токена
    $csrf_token = $_POST['csrf_token'] ?? '';
    if (!isset($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $csrf_token)) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Ошибка безопасности CSRF']);
        exit;
    }

    // Проверка времени жизни токена
    if (isset($_SESSION['csrf_token_time']) && time() - $_SESSION['csrf_token_time'] > 3600) {
        unset($_SESSION['csrf_token']);
        unset($_SESSION['csrf_token_time']);
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Сессия истекла']);
        exit;
    }

    $login = trim($_POST['login'] ?? '');
    $password = trim($_POST['password'] ?? '');

    // Базовая валидация
    if (empty($login) || empty($password)) {
        echo json_encode(['success' => false, 'message' => 'Заполните все поля']);
        exit;
    }

    // Ограничение длины
    if (strlen($login) > 100 || strlen($password) > 100) {
        echo json_encode(['success' => false, 'message' => 'Некорректные данные']);
        exit;
    }

    // Защита от брутфорса по IP
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    $user_ip = filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '0.0.0.0';
    
    try {
        // У таблицы login_attempts поле называется 'time', а не 'attempt_time'
        $stmt = $PDO->prepare("
            SELECT COUNT(*) as attempts 
            FROM login_attempts 
            WHERE ip = ? AND time > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
        ");
        $stmt->execute([$user_ip]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        $attempts = $result ? $result['attempts'] : 0;

        if ($attempts >= 5) {
            $delay = min(($attempts - 5) * 2, 30);
            sleep($delay);
            echo json_encode(['success' => false, 'message' => 'Слишком много попыток. Попробуйте позже.']);
            exit;
        }
    } catch (PDOException $e) {
        // Игнорируем ошибку если таблицы login_attempts не существует
        error_log('Login attempts check failed: ' . $e->getMessage());
    }

    try {
        // Поиск пользователя с подготовленным запросом
        // Убрал проверку active=1, так как в таблице нет поля active
        $stmt = $PDO->prepare("
            SELECT id, username, email, password_hash, user_folder, theme, verified, 
                   last_login, login_count, two_factor_enabled
            FROM users 
            WHERE (email = ? OR username = ?)
        ");
        $stmt->execute([$login, $login]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user) {
            // Проверка верификации
            if (!$user['verified']) {
                echo json_encode(['success' => false, 'message' => 'Аккаунт не подтвержден. Проверьте вашу почту.']);
                exit;
            }

            // Проверка пароля
            if (password_verify($password, $user['password_hash'])) {
                // Успешный вход
                session_regenerate_id(true);
                
                $_SESSION['user_id'] = $user['id'];
                $_SESSION['username'] = $user['username'];
                $_SESSION['user_folder'] = $user['user_folder'];
                $_SESSION['login_time'] = time();
                
                // Генерация нового CSRF токена
                $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
                $_SESSION['csrf_token_time'] = time();
                
                // Генерация токена для клиента
                $token = bin2hex(random_bytes(32));
                $_SESSION['auth_token'] = $token;

                try {
                    // Обновление информации пользователя
                    $stmt = $PDO->prepare("
                        UPDATE users 
                        SET last_login = NOW(), login_count = login_count + 1 
                        WHERE id = ?
                    ");
                    $stmt->execute([$user['id']]);
                } catch (PDOException $e) {
                    error_log('Update last_login failed: ' . $e->getMessage());
                    // Продолжаем выполнение даже если не удалось обновить
                }

                // Пытаемся создать записи в логах если таблицы существуют
                try {
                    // Запись сессии - поле называется ip_address
                    $stmt = $PDO->prepare("
                        INSERT INTO user_sessions (user_id, session_id, user_agent, ip_address, login_time) 
                        VALUES (?, ?, ?, ?, NOW())
                    ");
                    $stmt->execute([
                        $user['id'],
                        session_id(),
                        $_SERVER['HTTP_USER_AGENT'] ?? '',
                        $user_ip
                    ]);
                } catch (PDOException $e) {
                    // Игнорируем если таблицы нет или ошибка
                    error_log('User sessions insert failed: ' . $e->getMessage());
                }

                try {
                    // Логирование успешного входа
                    // В таблице security_logs поле называется 'ip', а не 'ip_address'
                    $stmt = $PDO->prepare("
                        INSERT INTO security_logs (user_id, action, details, ip, user_agent, timestamp) 
                        VALUES (?, 'LOGIN_SUCCESS', 'Успешный вход в систему', ?, ?, NOW())
                    ");
                    $stmt->execute([
                        $user['id'], 
                        $user_ip,
                        $_SERVER['HTTP_USER_AGENT'] ?? ''
                    ]);
                } catch (PDOException $e) {
                    // Игнорируем если таблицы нет
                    error_log('Security logs insert failed: ' . $e->getMessage());
                }

                try {
                    // Очистка неудачных попыток
                    $stmt = $PDO->prepare("DELETE FROM login_attempts WHERE ip = ?");
                    $stmt->execute([$user_ip]);
                } catch (PDOException $e) {
                    // Игнорируем если таблицы нет
                    error_log('Clear login attempts failed: ' . $e->getMessage());
                }

                echo json_encode([
                    'success' => true,
                    'token' => $token,
                    'user' => [
                        'name' => $user['username'],
                        'email' => $user['email'],
                        'theme' => $user['theme']
                    ]
                ]);
                
            } else {
                // Неудачная попытка входа
                try {
                    // В таблице login_attempts поле называется 'time', а не 'attempt_time'
                    $stmt = $PDO->prepare("
                        INSERT INTO login_attempts (ip, login, time) 
                        VALUES (?, ?, NOW())
                    ");
                    $stmt->execute([$user_ip, $login]);
                } catch (PDOException $e) {
                    error_log('Login attempts insert failed: ' . $e->getMessage());
                }
                
                try {
                    // Логирование неудачной попытки
                    $details = 'Неудачная попытка входа для: ' . $login;
                    $stmt = $PDO->prepare("
                        INSERT INTO security_logs (user_id, action, details, ip, user_agent, timestamp) 
                        VALUES (?, 'LOGIN_FAILED', ?, ?, ?, NOW())
                    ");
                    $stmt->execute([
                        $user['id'] ?? 0, 
                        $details, 
                        $user_ip,
                        $_SERVER['HTTP_USER_AGENT'] ?? ''
                    ]);
                } catch (PDOException $e) {
                    error_log('Security logs insert failed: ' . $e->getMessage());
                }
                
                echo json_encode(['success' => false, 'message' => 'Неверный логин или пароль']);
            }
        } else {
            // Пользователь не найден
            try {
                $stmt = $PDO->prepare("
                    INSERT INTO login_attempts (ip, login, time) 
                    VALUES (?, ?, NOW())
                ");
                $stmt->execute([$user_ip, $login]);
            } catch (PDOException $e) {
                error_log('Login attempts insert failed: ' . $e->getMessage());
            }
            
            echo json_encode(['success' => false, 'message' => 'Неверный логин или пароль']);
        }
    } catch (PDOException $e) {
        error_log('Login error: ' . $e->getMessage());
        error_log('Error trace: ' . $e->getTraceAsString());
        
        // Возвращаем более информативное сообщение
        echo json_encode([
            'success' => false, 
            'message' => 'Ошибка базы данных: ' . ($e->getCode() ? 'Код ' . $e->getCode() : '') . ' - ' . $e->getMessage()
        ]);
        exit;
    }
} else {
    // GET запрос - возвращаем CSRF токен
    echo json_encode([
        'success' => true,
        'csrf_token' => $_SESSION['csrf_token'] ?? '',
        'timestamp' => time()
    ]);
}
?>