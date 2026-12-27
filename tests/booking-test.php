<?php
declare(strict_types=1);
require __DIR__.'/../api/booking.php';
function must(bool $value, string $label): void {
    if (!$value) { throw new RuntimeException($label); }
}
$file = tempnam(sys_get_temp_dir(), 'zayelle-booking-');
$config = ['allowed_origins'=>['https://example.test'], 'rate_limit_file'=>$file, 'rate_limit_key'=>str_repeat('k', 64)];
$valid = ['name'=>'Test Client','organisation'=>'Example Organisation','phone'=>'+254 700 000000','email'=>'test@example.com','service'=>'Ushering & protocol',
    'date'=>(new DateTimeImmutable('tomorrow', new DateTimeZone('Africa/Nairobi')))->format('Y-m-d'),'location'=>'Nairobi','personnel'=>'10','website'=>''];
$deliveries = [];
$send = static function(array $fields, array $config) use (&$deliveries): void { $deliveries[] = booking_message($fields); };
$run = static function(array $data, string $method='POST', string $origin='https://example.test', string $ip='192.0.2.1', ?callable $sender=null) use($config,$send): array {
    return booking_handle($method,$origin,'application/json',json_encode($data),$ip,$config,$sender ?? $send);
};
try {
    must(BOOKING_RECIPIENT === 'zayelleventuresltd@gmail.com','Recipient');
    must($run($valid,'GET')['status']===405,'Method');
    must($run($valid,'POST','https://attacker.example')['status']===403,'Origin');
    foreach (['name'=>'','email'=>"a@example.com\r\nBcc: attacker@example.com",'phone'=>'abc',
        'date'=>'2000-01-01','service'=>'invalid','personnel'=>'0','website'=>'spam'] as $field=>$bad) {
        must($run(array_replace($valid,[$field=>$bad]))['status']===422,'Validation: '.$field);
    }
    must($run(array_replace($valid,['date'=>'2030-02-30']))['status']===422,'Invalid date');
    must(count($deliveries)===0,'Invalid requests must not send');
    must(booking_validate(array_replace($valid,['organisation'=>'','personnel'=>'']))['personnel']==='', 'Optional fields');
    must($run($valid)['status']===200,'Valid request');
    must(count($deliveries)===1 && strpos($deliveries[0],'Test Client')!==false && strpos($deliveries[0],'No. of personnel required: 10')!==false && strpos($deliveries[0],'Organisation: Example Organisation')!==false,'Delivery body');
    for ($i=0;$i<4;$i++) must($run($valid)['status']===200,'Permitted rate');
    must($run($valid)['status']===429,'Rate limit');
    must(count($deliveries)===5,'Throttled requests must not send');
    must($run($valid,'POST','https://example.test','192.0.2.2',static function(){throw new RuntimeException('fake SMTP error');})['status']===503,'Mail failure');
    must(strpos(file_get_contents($file),'192.0.2.1')===false,'IP must not be stored raw');
    echo "Booking PHP tests passed (mock mail transport only).\n";
} finally { unlink($file); }
