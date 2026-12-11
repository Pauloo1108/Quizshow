FROM php:8.2-apache

ENV QUIZSHOW_DATA_DIR=/tmp/quizshow-data

COPY . /var/www/html/
COPY docker-entrypoint.sh /usr/local/bin/quizshow-entrypoint

RUN test -s /var/www/html/assets/animations/Balken_1.mp4
RUN chmod +x /usr/local/bin/quizshow-entrypoint

EXPOSE 10000

ENTRYPOINT ["quizshow-entrypoint"]
CMD ["apache2-foreground"]
