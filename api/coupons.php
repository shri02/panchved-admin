<?php

if (isset($_GET['ping'])) { header('Content-Type: application/json'); echo json_encode(['ok' => true]); exit; }
/**
 * Ocayur Admin Portal - Coupons Management API
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

set_error_handler(function ($errno, $errstr, $errfile, $errline) {
    if (!(error_reporting() & $errno)) {
        return false;
    }
    throw new \ErrorException($errstr, 0, $errno, $errfile, $errline);
});

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    require_once __DIR__ . '/database.php';
    require_once __DIR__ . '/activity_logger.php';

    if (!isset($connection1) || !($connection1 instanceof mysqli)) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Database connection unavailable.']);
        exit();
    }

    date_default_timezone_set('Asia/Kolkata');

    $tblCheck = mysqli_query($connection1, "SHOW TABLES LIKE 'coupons'");
    if (!$tblCheck || mysqli_num_rows($tblCheck) === 0) {
        echo json_encode([
            'success' => false,
            'missing_tables' => true,
            'message' => 'Coupons tables are not created yet. Please run coupons_schema.sql in your database.',
            'coupons' => [],
            'usages' => []
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $coupons = [];
        $res = mysqli_query($connection1, "SELECT * FROM `coupons` ORDER BY `id` DESC");
        while ($row = mysqli_fetch_assoc($res)) {
            $coupons[] = [
                'id' => (int)$row['id'],
                'code' => $row['code'],
                'title' => $row['title'] ?: '',
                'discount_type' => $row['discount_type'],
                'discount_value' => (float)$row['discount_value'],
                'applicable_to' => $row['applicable_to'],
                'min_amount' => (float)$row['min_amount'],
                'max_discount' => $row['max_discount'] !== null ? (float)$row['max_discount'] : null,
                'usage_limit' => $row['usage_limit'] !== null ? (int)$row['usage_limit'] : null,
                'per_user_limit' => isset($row['per_user_limit']) && $row['per_user_limit'] !== null ? (int)$row['per_user_limit'] : null,
                'is_free_bypass' => !empty($row['is_free_bypass']),
                'used_count' => (int)$row['used_count'],
                'valid_from' => $row['valid_from'],
                'valid_until' => $row['valid_until'],
                'status' => $row['status'],
                'created_at' => $row['created_at']
            ];
        }

        $usages = [];
        $uCheck = mysqli_query($connection1, "SHOW TABLES LIKE 'coupon_usages'");
        if ($uCheck && mysqli_num_rows($uCheck) > 0) {
            $uRes = mysqli_query($connection1, "SELECT * FROM `coupon_usages` ORDER BY `id` DESC LIMIT 50");
            while ($uRow = mysqli_fetch_assoc($uRes)) {
                $usages[] = $uRow;
            }
        }

        echo json_encode([
            'success' => true,
            'coupons' => $coupons,
            'usages' => $usages
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }

    if ($method === 'POST') {
        $raw = file_get_contents('php://input');
        $input = json_decode($raw, true);
        if (!is_array($input)) {
            $input = $_POST;
        }

        $action = trim((string)($input['action'] ?? 'create'));

        if ($action === 'create') {
            $code = strtoupper(preg_replace('/[^A-Z0-9_-]/i', '', trim((string)($input['code'] ?? ''))));
            $title = trim((string)($input['title'] ?? ''));
            $discountType = ($input['discount_type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent';
            $discountValue = (float)($input['discount_value'] ?? 0);
            $applicableTo = in_array(($input['applicable_to'] ?? 'all'), ['all', 'doctor', 'patient'], true) ? $input['applicable_to'] : 'all';
            $minAmount = max(0, (float)($input['min_amount'] ?? 0));
            $maxDiscount = (isset($input['max_discount']) && $input['max_discount'] !== '' && $input['max_discount'] !== null) ? (float)$input['max_discount'] : null;
            $usageLimit = (isset($input['usage_limit']) && $input['usage_limit'] !== '' && intval($input['usage_limit']) > 0) ? intval($input['usage_limit']) : null;
            $perUserLimit = (isset($input['per_user_limit']) && $input['per_user_limit'] !== '' && intval($input['per_user_limit']) > 0) ? intval($input['per_user_limit']) : null;
            $isFreeBypass = !empty($input['is_free_bypass']) ? 1 : 0;
            $validFrom = !empty($input['valid_from']) ? trim((string)$input['valid_from']) : null;
            $validUntil = !empty($input['valid_until']) ? trim((string)$input['valid_until']) : null;
            $status = ($input['status'] ?? 'Active') === 'Inactive' ? 'Inactive' : 'Active';

            if ($code === '') {
                $code = 'OCA' . strtoupper(substr(md5(uniqid('', true)), 0, 6));
            }
            if ($isFreeBypass) {
                $discountType = 'percent';
                $discountValue = 100;
            }
            if ($discountValue <= 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Discount value must be greater than 0.']);
                exit();
            }
            if ($discountType === 'percent' && $discountValue > 100) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Percentage discount cannot exceed 100%.']);
                exit();
            }

            $chkStmt = mysqli_prepare($connection1, "SELECT id FROM `coupons` WHERE `code` = ? LIMIT 1");
            mysqli_stmt_bind_param($chkStmt, "s", $code);
            mysqli_stmt_execute($chkStmt);
            $chkRes = mysqli_stmt_get_result($chkStmt);
            if ($chkRes && mysqli_num_rows($chkRes) > 0) {
                mysqli_stmt_close($chkStmt);
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => "Coupon code '{$code}' already exists."]);
                exit();
            }
            mysqli_stmt_close($chkStmt);

            $stmt = mysqli_prepare($connection1, "INSERT INTO `coupons` (`code`, `title`, `discount_type`, `discount_value`, `applicable_to`, `min_amount`, `max_discount`, `usage_limit`, `per_user_limit`, `is_free_bypass`, `valid_from`, `valid_until`, `status`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            mysqli_stmt_bind_param($stmt, "sssdsddiiisss", $code, $title, $discountType, $discountValue, $applicableTo, $minAmount, $maxDiscount, $usageLimit, $perUserLimit, $isFreeBypass, $validFrom, $validUntil, $status);
            mysqli_stmt_execute($stmt);
            $newId = mysqli_insert_id($connection1);
            mysqli_stmt_close($stmt);

            try {
                recordActivity($connection1, [
                    'module' => 'Coupons',
                    'action' => 'coupon.created',
                    'entity_type' => 'Coupon',
                    'entity_id' => (string)$newId,
                    'entity_name' => $code,
                    'description' => "Created coupon {$code} ({$discountType}: {$discountValue}, applicable to {$applicableTo})",
                    'metadata' => [
                        'title' => $title,
                        'discount_type' => $discountType,
                        'discount_value' => $discountValue,
                        'applicable_to' => $applicableTo,
                        'usage_limit' => $usageLimit,
                        'per_user_limit' => $perUserLimit,
                        'is_free_bypass' => $isFreeBypass
                    ]
                ]);
            } catch (Throwable $logEx) {}

            echo json_encode([
                'success' => true,
                'message' => "Coupon '{$code}' created successfully.",
                'id' => $newId,
                'code' => $code
            ], JSON_UNESCAPED_UNICODE);
            exit();
        }

        if ($action === 'toggle_status') {
            $id = intval($input['id'] ?? 0);
            $newStatus = ($input['status'] ?? 'Active') === 'Inactive' ? 'Inactive' : 'Active';
            if ($id <= 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid coupon ID.']);
                exit();
            }
            $stmt = mysqli_prepare($connection1, "UPDATE `coupons` SET `status` = ? WHERE `id` = ?");
            mysqli_stmt_bind_param($stmt, "si", $newStatus, $id);
            mysqli_stmt_execute($stmt);
            mysqli_stmt_close($stmt);

            try {
                recordActivity($connection1, [
                    'module' => 'Coupons',
                    'action' => 'coupon.status_changed',
                    'entity_type' => 'Coupon',
                    'entity_id' => (string)$id,
                    'description' => "Updated coupon #{$id} status to {$newStatus}",
                    'metadata' => ['status' => $newStatus]
                ]);
            } catch (Throwable $logEx) {}
            echo json_encode(['success' => true, 'message' => "Coupon status updated to {$newStatus}."]);
            exit();
        }

        if ($action === 'delete') {
            $id = intval($input['id'] ?? 0);
            if ($id <= 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid coupon ID.']);
                exit();
            }
            $stmt = mysqli_prepare($connection1, "DELETE FROM `coupons` WHERE `id` = ? LIMIT 1");
            mysqli_stmt_bind_param($stmt, "i", $id);
            mysqli_stmt_execute($stmt);
            mysqli_stmt_close($stmt);

            try {
                recordActivity($connection1, [
                    'module' => 'Coupons',
                    'action' => 'coupon.deleted',
                    'entity_type' => 'Coupon',
                    'entity_id' => (string)$id,
                    'description' => "Deleted coupon #{$id}"
                ]);
            } catch (Throwable $logEx) {}
            echo json_encode(['success' => true, 'message' => 'Coupon deleted successfully.']);
            exit();
        }

        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Unsupported action.']);
        exit();
    }

    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
} catch (mysqli_sql_exception $e) {
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(500);
    }
    echo json_encode([
        'success' => false,
        'message' => 'Database error: ' . $e->getMessage(),
        'error_type' => 'mysqli_sql_exception',
        'error_code' => $e->getCode(),
        'sqlstate' => method_exists($e, 'getSqlState') ? $e->getSqlState() : null,
        'error_details' => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(500);
    }
    echo json_encode([
        'success' => false,
        'message' => 'Server error: ' . $e->getMessage(),
        'error_type' => get_class($e),
        'error_code' => $e->getCode(),
        'sqlstate' => null,
        'error_details' => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}
?>
