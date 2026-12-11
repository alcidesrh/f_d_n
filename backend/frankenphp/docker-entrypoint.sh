#!/bin/sh
set -e

if [ "$1" = 'frankenphp' ] || [ "$1" = 'php' ] || [ "$1" = 'bin/console' ]; then
	if [ -z "$(ls -A 'vendor/' 2>/dev/null)" ]; then
		composer install --prefer-dist --no-progress --no-interaction
	fi

	if [ "$APP_ENV" != 'prod' ]; then
		php bin/console -V
	fi

	# APP_SECRET firma las llaves de «Mis compras», las URL de archivos y los códigos de abordaje:
	# vacío, cualquiera las fabrica. En producción no se arranca sin él.
	if [ "$APP_ENV" = 'prod' ]; then
		if [ -z "${APP_SECRET:-}" ]; then
			echo 'APP_SECRET está vacío: defínalo en .env.prod.local (openssl rand -hex 32).' >&2
			exit 1
		elif [ "${#APP_SECRET}" -lt 32 ]; then
			echo 'Aviso: APP_SECRET tiene menos de 32 caracteres; use uno más largo (openssl rand -hex 32).' >&2
		fi
	fi

	if [ -n "${DATABASE_URL:-}" ] || grep -q ^DATABASE_URL= .env 2>/dev/null; then
		echo 'Waiting for database to be ready...'
		ATTEMPTS_LEFT_TO_REACH_DATABASE=60
		until [ $ATTEMPTS_LEFT_TO_REACH_DATABASE -eq 0 ] || DATABASE_ERROR=$(php bin/console dbal:run-sql -q "SELECT 1" 2>&1); do
			# Retry for the full window: transient failures (e.g. "Temporary failure
			# in name resolution" reported as exit 255) must not abort startup early.
			sleep 1
			ATTEMPTS_LEFT_TO_REACH_DATABASE=$((ATTEMPTS_LEFT_TO_REACH_DATABASE - 1))
		done

		if [ $ATTEMPTS_LEFT_TO_REACH_DATABASE -eq 0 ]; then
			echo 'The database is not up or not reachable:'
			echo "$DATABASE_ERROR"
			exit 1
		else
			echo 'The database is now ready and reachable'
		fi

		# Las migraciones no corren aquí: las aplica `make deploy` (en desarrollo, `make migrate`)
		# antes de reiniciar, para no arrancar con el código nuevo sobre el esquema viejo.

		# Metadata del cliente (ADR-036): configuración de entidades al día con el mapeo y,
		# si cambió el schema GraphQL o la configuración, una revisión para los navegadores.
		# Solo en el contenedor del servidor (el worker usa la misma imagen y se reinicia cada
		# hora). Si falla (p. ej. base sin migrar) avisa y arranca igual.
		if [ "$1" = 'frankenphp' ]; then
			php bin/console app:metadata:revisar --sincronizar --no-interaction || echo 'No se pudo revisar la metadata del cliente (app:metadata:revisar).'
		fi
	fi

	echo 'PHP app ready!'
fi

exec docker-php-entrypoint "$@"
