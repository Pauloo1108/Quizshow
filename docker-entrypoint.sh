#!/bin/sh
set -eu

port="${PORT:-10000}"
data_dir="${QUIZSHOW_DATA_DIR:-/tmp/quizshow-data}"

sed -i "s/Listen 80/Listen ${port}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${port}>/" /etc/apache2/sites-available/000-default.conf

mkdir -p "$data_dir"
chown www-data:www-data "$data_dir"

exec docker-php-entrypoint "$@"
