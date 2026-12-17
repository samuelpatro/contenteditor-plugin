<?php namespace Samuell\ContentEditor\Http\Middleware;

use Backend\Facades\BackendAuth;
use Closure;
use Config;
use Session;

/**
 * EditorPermissionsMiddleware
 *
 * Allow only backend users with editor permission and verify CSRF tokens on mutating requests.
 */
class EditorPermissionsMiddleware
{
    public function handle($request, Closure $next)
    {
        $backendUser = BackendAuth::getUser();
        if (!$backendUser || !$backendUser->hasAccess('samuell.contenteditor.editor')) {
            return abort(404);
        }

        if ($this->shouldVerifyCsrf($request) && !$this->hasValidCsrfToken($request)) {
            return abort(403, 'Invalid security token');
        }

        return $next($request);
    }

    protected function shouldVerifyCsrf($request): bool
    {
        if (!Config::get('system.enable_csrf_protection', true)) {
            return false;
        }

        $method = strtoupper((string) $request->method());

        return !in_array($method, ['GET', 'HEAD', 'OPTIONS'], true);
    }

    protected function hasValidCsrfToken($request): bool
    {
        $sessionToken = (string) Session::token();
        if ($sessionToken === '') {
            return false;
        }

        $requestToken = (string) ($request->header('X-CSRF-TOKEN') ?: $request->input('_token', ''));

        return $requestToken !== '' && hash_equals($sessionToken, $requestToken);
    }
}
