<?php

namespace App\Entity\Enum;

/**
 * Entrada del índice del manual (ADR-083). Tema: agrupa subtemas y
 * tutoriales, sin contenido propio más que su resumen. Tutorial: la hoja,
 * con sus bloques (texto, imágenes, videos, documentos).
 */
enum TipoEntradaManual: string
{
    case Tema = "tema";
    case Tutorial = "tutorial";
}
