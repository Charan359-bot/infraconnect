<?php
/**
 * InfraConnect – Feedback Handler (feedback.php)
 * SDG 9 Project
 *
 * Handles POST requests from the feedback form.
 * Stores feedback to a local JSON file and optionally sends email.
 *
 * USAGE: Set this file on a PHP-capable server (not needed for GitHub Pages).
 * For GitHub Pages, feedback is stored in localStorage (JS fallback).
 */

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Handle preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed.']);
    exit();
}

// ── CONFIG ──────────────────────────────────────────────
$FEEDBACK_FILE = __DIR__ . '/data/feedback.json';
$ADMIN_EMAIL   = 'your-email@example.com'; // Replace with your email
$SEND_EMAIL    = false; // Set true to enable email notifications

// ── SANITIZE INPUT ───────────────────────────────────────
function sanitize($val, $maxLen = 500) {
    return htmlspecialchars(strip_tags(trim(substr($val ?? '', 0, $maxLen))), ENT_QUOTES, 'UTF-8');
}

$name    = sanitize($_POST['name'] ?? '', 80);
$email   = filter_var($_POST['email'] ?? '', FILTER_SANITIZE_EMAIL);
$type    = sanitize($_POST['type'] ?? '', 30);
$rating  = intval($_POST['rating'] ?? 0);
$message = sanitize($_POST['message'] ?? '', 1000);

// ── VALIDATE ─────────────────────────────────────────────
if (empty($message)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Feedback message is required.']);
    exit();
}

if ($rating < 0 || $rating > 5) {
    $rating = 0;
}

if (!empty($email) && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Invalid email address.']);
    exit();
}

// ── BUILD RECORD ─────────────────────────────────────────
$record = [
    'id'        => uniqid('fb_', true),
    'name'      => $name,
    'email'     => $email,
    'type'      => $type,
    'rating'    => $rating,
    'message'   => $message,
    'ip'        => $_SERVER['REMOTE_ADDR'] ?? 'unknown',
    'timestamp' => date('Y-m-d H:i:s'),
];

// ── STORE TO FILE ─────────────────────────────────────────
$dataDir = dirname($FEEDBACK_FILE);
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}

$existing = [];
if (file_exists($FEEDBACK_FILE)) {
    $raw = file_get_contents($FEEDBACK_FILE);
    $existing = json_decode($raw, true) ?: [];
}

array_unshift($existing, $record); // newest first

// Keep last 500 entries
if (count($existing) > 500) {
    $existing = array_slice($existing, 0, 500);
}

$written = file_put_contents($FEEDBACK_FILE, json_encode($existing, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

if ($written === false) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Could not save feedback. Check server permissions.']);
    exit();
}

// ── OPTIONAL EMAIL NOTIFICATION ───────────────────────────
if ($SEND_EMAIL && !empty($ADMIN_EMAIL)) {
    $subject = "[InfraConnect Feedback] [{$type}] from {$name}";
    $body = "New feedback received:\n\n"
          . "Name:    {$name}\n"
          . "Email:   {$email}\n"
          . "Type:    {$type}\n"
          . "Rating:  {$rating}/5\n"
          . "Time:    {$record['timestamp']}\n\n"
          . "Message:\n{$message}\n";
    $headers = "From: noreply@infraconnect.gov.in\r\nReply-To: {$email}";
    @mail($ADMIN_EMAIL, $subject, $body, $headers);
}

// ── RESPOND ───────────────────────────────────────────────
echo json_encode([
    'status'  => 'success',
    'message' => 'Thank you! Your feedback has been recorded.',
    'id'      => $record['id'],
]);
?>