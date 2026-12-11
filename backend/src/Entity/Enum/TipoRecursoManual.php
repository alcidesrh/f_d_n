<?php

namespace App\Entity\Enum;

/** Archivo de la biblioteca del manual (ADR-083), según su contenido: el bloque del mismo nombre lo muestra. */
enum TipoRecursoManual: string
{
    case Imagen = "imagen";
    case Video = "video";
    case Documento = "documento";
}
