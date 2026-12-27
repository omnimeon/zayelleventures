<?php
// Copy to a PRIVATE location outside the public web root. Never commit the filled config.
// Adjust origin(s), SMTP settings and absolute directory for the actual Truehost account.
return [
    'allowed_origins' => ['https://your-domain.example', 'https://www.your-domain.example'],
    'smtp_host' => 'mail.your-domain.example',
    'smtp_port' => 465, // Truehost's authenticated SMTP settings: 465 or 587
    'smtp_username' => 'bookings@your-domain.example',
    'smtp_password' => 'REPLACE_WITH_MAILBOX_PASSWORD',
    'autoload' => __DIR__.'/vendor/autoload.php',
    'rate_limit_file' => __DIR__.'/rate-limit.json',
    'rate_limit_key' => 'REPLACE_WITH_RANDOM_SECRET_AT_LEAST_32_CHARACTERS',
];
