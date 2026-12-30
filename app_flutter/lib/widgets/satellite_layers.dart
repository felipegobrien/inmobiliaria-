import 'package:flutter_map/flutter_map.dart';

const _esri = 'https://server.arcgisonline.com/ArcGIS/rest/services';

/// Fondo de todos los mapas: satélite con nombres de calles y lugares (Esri).
List<TileLayer> satelliteLayers() => [
      for (final layer in const [
        'World_Imagery',
        'Reference/World_Transportation',
        'Reference/World_Boundaries_and_Places',
      ])
        TileLayer(
          urlTemplate: '$_esri/$layer/MapServer/tile/{z}/{y}/{x}',
          userAgentPackageName: 'com.example.inmobiliaria',
        ),
    ];
