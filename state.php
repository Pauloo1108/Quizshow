<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

$questionCount = 15;
$configuredStorageDirectory = getenv('QUIZSHOW_DATA_DIR');
$storageDirectory = $configuredStorageDirectory !== false && trim($configuredStorageDirectory) !== ''
    ? rtrim($configuredStorageDirectory, DIRECTORY_SEPARATOR)
    : __DIR__ . DIRECTORY_SEPARATOR . 'data';
$storageFile = $storageDirectory . DIRECTORY_SEPARATOR . 'game-state.json';

function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function defaultState(int $questionCount): array
{
    $fieldStates = [];
    for ($question = 0; $question < $questionCount; $question++) {
        $fieldStates[] = [];
        for ($answer = 0; $answer < 4; $answer++) {
            $fieldStates[$question][] = ['stadt' => false, 'land' => false, 'correct' => false];
        }
    }

    return [
        'current' => 0,
        'selected' => null,
        'revealed' => false,
        'answers' => array_fill(0, $questionCount, null),
        'reveals' => array_fill(0, $questionCount, false),
        'fieldStates' => $fieldStates,
    ];
}

function validState($state, int $questionCount): bool
{
    if (!is_array($state) ||
        !isset($state['current']) ||
        !is_int($state['current']) ||
        $state['current'] < 0 ||
        $state['current'] >= $questionCount ||
        !array_key_exists('selected', $state) ||
        !($state['selected'] === null || (is_int($state['selected']) && $state['selected'] >= 0 && $state['selected'] < 4)) ||
        !isset($state['revealed']) ||
        !is_bool($state['revealed']) ||
        !isset($state['answers']) ||
        !is_array($state['answers']) ||
        count($state['answers']) !== $questionCount ||
        !isset($state['reveals']) ||
        !is_array($state['reveals']) ||
        count($state['reveals']) !== $questionCount ||
        !isset($state['fieldStates']) ||
        !is_array($state['fieldStates']) ||
        count($state['fieldStates']) !== $questionCount) {
        return false;
    }

    foreach ($state['answers'] as $answer) {
        if (!($answer === null || (is_int($answer) && $answer >= 0 && $answer < 4))) {
            return false;
        }
    }
    foreach ($state['reveals'] as $revealed) {
        if (!is_bool($revealed)) {
            return false;
        }
    }
    foreach ($state['fieldStates'] as $fields) {
        if (!is_array($fields) || count($fields) !== 4) {
            return false;
        }
        foreach ($fields as $field) {
            if (!is_array($field) ||
                !array_key_exists('stadt', $field) ||
                !is_bool($field['stadt']) ||
                !array_key_exists('land', $field) ||
                !is_bool($field['land']) ||
                !array_key_exists('correct', $field) ||
                !is_bool($field['correct'])) {
                return false;
            }
        }
    }
    return true;
}

function readRecord($handle, int $questionCount): array
{
    rewind($handle);
    $contents = stream_get_contents($handle);
    if ($contents === '' || $contents === false) {
        return ['revision' => 0, 'state' => defaultState($questionCount)];
    }

    $record = json_decode($contents, true);
    if (!is_array($record) ||
        !isset($record['revision']) ||
        !is_int($record['revision']) ||
        $record['revision'] < 0 ||
        !isset($record['state']) ||
        !is_array($record['state'])) {
        respond(['error' => 'Der gespeicherte Spielstand ist ungültig.'], 500);
    }
    if (!array_key_exists('fieldStates', $record['state'])) {
        $record['state']['fieldStates'] = defaultState($questionCount)['fieldStates'];
    }
    if (!validState($record['state'], $questionCount)) {
        respond(['error' => 'Der gespeicherte Spielstand ist ungültig.'], 500);
    }
    return $record;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    if (!is_file($storageFile)) {
        respond([
            'revision' => 0,
            'state' => defaultState($questionCount),
            'initialized' => false,
        ]);
    }

    $handle = fopen($storageFile, 'rb');
    if ($handle === false) {
        respond(['error' => 'Der gespeicherte Spielstand kann nicht gelesen werden.'], 500);
    }
    if (!flock($handle, LOCK_SH)) {
        fclose($handle);
        respond(['error' => 'Der Spielstand ist momentan gesperrt.'], 503);
    }
    $record = readRecord($handle, $questionCount);
    flock($handle, LOCK_UN);
    fclose($handle);
    $record['initialized'] = true;
    respond($record);
}

if ($method !== 'POST') {
    header('Allow: GET, POST');
    respond(['error' => 'Nur GET und POST werden unterstützt.'], 405);
}

$request = json_decode(file_get_contents('php://input'), true);
if (!is_array($request) || !isset($request['state']) || !validState($request['state'], $questionCount)) {
    respond(['error' => 'Der übermittelte Spielstand ist ungültig.'], 400);
}

if (!is_dir($storageDirectory) && !mkdir($storageDirectory, 0775, true) && !is_dir($storageDirectory)) {
    respond(['error' => 'Der Speicherordner für den Spielstand kann nicht erstellt werden.'], 500);
}

$handle = fopen($storageFile, 'c+');
if ($handle === false) {
    respond(['error' => 'Der Spielstand kann nicht gespeichert werden.'], 500);
}
if (!flock($handle, LOCK_EX)) {
    fclose($handle);
    respond(['error' => 'Der Spielstand ist momentan gesperrt.'], 503);
}

$previous = readRecord($handle, $questionCount);
$record = [
    'revision' => $previous['revision'] + 1,
    'state' => $request['state'],
];
$encoded = json_encode($record, JSON_UNESCAPED_UNICODE);
rewind($handle);
if (!ftruncate($handle, 0) || fwrite($handle, $encoded) === false || !fflush($handle)) {
    flock($handle, LOCK_UN);
    fclose($handle);
    respond(['error' => 'Der Spielstand konnte nicht vollständig gespeichert werden.'], 500);
}
flock($handle, LOCK_UN);
fclose($handle);
$record['initialized'] = true;
respond($record);
