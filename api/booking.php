<?php
declare(strict_types=1);

// Receives the form's JSON, validates it and sends an enquiry using authenticated SMTP.
// No booking data or SMTP credentials are stored in the public website directory.
const BOOKING_RECIPIENT = 'zayelleventuresltd@gmail.com';
const BOOKING_SERVICES = [
    'Ushering & protocol', 'Event planning & coordination', 'Brand activations',
    'Meet & assist', 'Concierge & VIP services', 'Transport & accommodation',
    'Professional staffing', 'Translation & interpretation',
    'Multiple services / Other',
];

function booking_result(int $status, string $message): array
{
    return ['status' => $status, 'body' => ['ok' => $status === 200, 'message' => $message]];
}

function booking_validate(array $data): array
{
    $fields = [];
    $lengths = ['name'=>100,'organisation'=>160,'phone'=>35,'email'=>120,'service'=>100,'date'=>10,'personnel'=>6,'location'=>150,'website'=>100];
    foreach ($lengths as $key => $limit) {
        $value = $data[$key] ?? '';
        if (!is_string($value) || !preg_match('//u', $value) || strlen($value) > $limit * 4 ||
            preg_match_all('/./us', $value) > $limit || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $value)) {
            throw new InvalidArgumentException('Please check the information you entered.');
        }
        if (preg_match('/[\r\n]/', $value)) {
            throw new InvalidArgumentException('Please check the information you entered.');
        }
        $fields[$key] = trim($value);
    }
    foreach (['name','phone','email','service','date','location'] as $key) {
        if ($fields[$key] === '') {
            throw new InvalidArgumentException('Please fill in all required fields.');
        }
    }
    if ($fields['website'] !== '') {
        throw new InvalidArgumentException('Please leave the hidden field empty and try again.');
    }
    $phoneDigits = preg_replace('/\D/', '', $fields['phone']);
    if (!preg_match('/^\+?[0-9 .()\-]+$/D', $fields['phone']) || strlen($phoneDigits) < 7 || strlen($phoneDigits) > 15) {
        throw new InvalidArgumentException('Please enter a valid phone number.');
    }
    if (!filter_var($fields['email'], FILTER_VALIDATE_EMAIL)) {
        throw new InvalidArgumentException('Please enter a valid email address.');
    }
    if (!in_array($fields['service'], BOOKING_SERVICES, true)) {
        throw new InvalidArgumentException('Please select a service.');
    }
    $zone = new DateTimeZone('Africa/Nairobi');
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $fields['date'], $zone);
    if (!$date || $date->format('Y-m-d') !== $fields['date'] || $date < new DateTimeImmutable('today', $zone)) {
        throw new InvalidArgumentException('Please select a valid event date that is not in the past.');
    }
    if ($fields['personnel'] !== '' && (!ctype_digit($fields['personnel']) || (int)$fields['personnel'] < 1 || (int)$fields['personnel'] > 100000)) {
        throw new InvalidArgumentException('Please enter a valid number of personnel.');
    }
    $fields['date'] = $date->format('j F Y');
    unset($fields['website']);
    return $fields;
}

// A small private, locked state file stores only hashed IP keys and timestamps.
function booking_allow_request(string $file, string $key, string $ip, int $now): bool
{
    if (strlen($key) < 32) {
        throw new RuntimeException('Invalid rate limit key');
    }
    $handle = fopen($file, 'c+');
    if (!$handle) {
        throw new RuntimeException('Rate limit storage unavailable');
    }
    try {
        @chmod($file, 0600);
        if (!flock($handle, LOCK_EX)) {
            throw new RuntimeException('Rate limit lock unavailable');
        }
        $raw = stream_get_contents($handle, 65537);
        if ($raw === false || strlen($raw) > 65536) {
            throw new RuntimeException('Invalid rate limit state');
        }
        $records = $raw === '' ? [] : json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($records)) {
            throw new RuntimeException('Invalid rate limit state');
        }
        $records = array_values(array_filter($records, static function ($record) use ($now) {
            return is_array($record) && isset($record['id'], $record['at']) && $record['at'] > $now - 3600;
        }));
        $id = hash_hmac('sha256', $ip, $key);
        $recent = count(array_filter($records, static fn($r) => $r['id'] === $id && $r['at'] > $now - 900));
        if ($recent >= 5 || count($records) >= 60) {
            return false;
        }
        $records[] = ['id'=>$id, 'at'=>$now];
        $next = json_encode($records, JSON_THROW_ON_ERROR);
        if (!rewind($handle) || !ftruncate($handle, 0) || fwrite($handle, $next) !== strlen($next) || !fflush($handle)) {
            throw new RuntimeException('Rate limit storage unavailable');
        }
        return true;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function booking_message(array $fields): string
{
    return implode("\n", [
        'New booking enquiry from the Zayelle Ventures website', '',
        'Full name: '.$fields['name'], 'Organisation: '.($fields['organisation'] ?: 'Individual / not specified'),
        'Email: '.$fields['email'], 'Telephone: '.$fields['phone'],
        'Service required: '.$fields['service'], 'Preferred date: '.$fields['date'], 'Event location: '.$fields['location'],
        'No. of personnel required: '.($fields['personnel'] ?: 'To be confirmed'),
    ]);
}

function booking_send(array $fields, array $config): void
{
    require_once $config['autoload'];
    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = $config['smtp_host'];
    $mail->Port = (int)$config['smtp_port'];
    $mail->SMTPAuth = true;
    $mail->Username = $config['smtp_username'];
    $mail->Password = $config['smtp_password'];
    $mail->SMTPSecure = $mail->Port === 465
        ? \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS
        : \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Timeout = 12;
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($config['smtp_username'], 'Zayelle Ventures website');
    $mail->addAddress(BOOKING_RECIPIENT);
    $mail->addReplyTo($fields['email'], $fields['name']);
    $mail->Subject = 'New booking enquiry - '.$fields['service'];
    $mail->Body = booking_message($fields);
    $mail->isHTML(false);
    $mail->send();
}

function booking_handle(string $method, string $origin, string $type, string $raw, string $ip, array $config, callable $send): array
{
    if ($method !== 'POST') {
        return booking_result(405, 'Method not allowed.');
    }
    if (!in_array($origin, $config['allowed_origins'] ?? [], true)) {
        return booking_result(403, 'Please submit the enquiry from the Zayelle website.');
    }
    if (!preg_match('/^application\/json(?:\s*;|$)/i', $type)) {
        return booking_result(415, 'Unsupported request format.');
    }
    if (strlen($raw) > 12288) {
        return booking_result(413, 'Your enquiry is too long.');
    }
    try {
        $data = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        if (!is_array($data)) {
            return booking_result(400, 'Invalid request.');
        }
        $fields = booking_validate($data);
    } catch (JsonException $e) {
        return booking_result(400, 'Invalid request.');
    } catch (InvalidArgumentException $e) {
        return booking_result(422, $e->getMessage());
    }
    try {
        if (!booking_allow_request($config['rate_limit_file'], $config['rate_limit_key'], $ip, time())) {
            return booking_result(429, 'Too many enquiries. Please try again later or email us directly.');
        }
        $send($fields, $config);
        return booking_result(200, 'Your booking enquiry has been submitted.');
    } catch (Throwable $e) {
        // Do not log user details, SMTP credentials, or raw provider errors.
        error_log('Zayelle booking: mail or rate limit service unavailable.');
        return booking_result(503, 'We could not confirm your enquiry was sent. Please email us directly or try again.');
    }
}

function booking_endpoint(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        $result = booking_result(405, 'Method not allowed.');
    } else {
        // The default is outside public_html when this script is public_html/api/booking.php.
        $path = getenv('ZAYELLE_BOOKING_CONFIG') ?: dirname(__DIR__, 2).'/zayelle-booking/config.php';
        try {
            if (!is_file($path) || !is_readable($path)) {
                throw new RuntimeException('Configuration unavailable');
            }
            $config = require $path;
            if (!is_array($config)) {
                throw new RuntimeException('Configuration unavailable');
            }
            $raw = file_get_contents('php://input', false, null, 0, 12289);
            $result = booking_handle('POST', $_SERVER['HTTP_ORIGIN'] ?? '', $_SERVER['CONTENT_TYPE'] ?? '', $raw === false ? '' : $raw, $_SERVER['REMOTE_ADDR'] ?? '', $config, 'booking_send');
        } catch (Throwable $e) {
            error_log('Zayelle booking: configuration unavailable.');
            $result = booking_result(503, 'Online booking is temporarily unavailable. Please email us directly.');
        }
    }
    http_response_code($result['status']);
    echo json_encode($result['body'], JSON_UNESCAPED_UNICODE);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    booking_endpoint();
}
