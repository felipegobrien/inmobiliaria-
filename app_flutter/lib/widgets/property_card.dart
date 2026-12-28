import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../models/property.dart';
import '../theme.dart';
import '../services/favorites_manager.dart';

class PropertyCard extends StatefulWidget {
  final Property property;
  final VoidCallback onTap;

  const PropertyCard({super.key, required this.property, required this.onTap});

  @override
  State<PropertyCard> createState() => _PropertyCardState();
}

class _PropertyCardState extends State<PropertyCard> {
  final _pageCtrl = PageController();
  int _page = 0;

  @override
  void dispose() {
    _pageCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final property = widget.property;
    final images = property.images;

    return GestureDetector(
      onTap: widget.onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 18),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(
            color: property.isPremium
                ? const Color(0xFFC9A24B) // borde dorado para Premium
                : Colors.transparent,
            width: property.isPremium ? 1.5 : 1,
          ),
          boxShadow: AppColors.cardShadow,
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Barra de destacado arriba de la ficha (sigue la forma de la card)
            if (property.isPremium)
              _featuredBar(
                bg: AppColors.dark,
                fg: AppColors.gold,
                icon: Icons.workspace_premium,
                label: 'PREMIUM',
              )
            else if (property.isOrangeFeatured)
              _featuredBar(
                bg: AppColors.accent,
                fg: AppColors.text,
                icon: Icons.star,
                label: 'DESTACADO',
              ),

            // Carrusel de fotos
            Stack(
              children: [
                AspectRatio(
                  aspectRatio: 16 / 10,
                  child: images.isEmpty
                      ? Container(
                          color: const Color(0xFFF1F1F3),
                          alignment: Alignment.center,
                          child: const Text('Sin foto',
                              style: TextStyle(color: Colors.grey)),
                        )
                      : PageView.builder(
                          controller: _pageCtrl,
                          itemCount: images.length,
                          onPageChanged: (i) => setState(() => _page = i),
                          itemBuilder: (_, i) => CachedNetworkImage(
                            imageUrl: images[i].url,
                            fit: BoxFit.cover,
                            width: double.infinity,
                            placeholder: (_, __) =>
                                Container(color: const Color(0xFFF1F1F3)),
                            errorWidget: (_, __, ___) => Container(
                              color: const Color(0xFFF1F1F3),
                              alignment: Alignment.center,
                              child: const Icon(Icons.image_not_supported_outlined,
                                  color: Colors.grey),
                            ),
                          ),
                        ),
                ),
                // Operación (el destacado ahora va en la barra superior)
                Positioned(
                  left: 12,
                  top: 12,
                  child: _bubble(
                    child: Text(
                      operationLabels[property.operation] ?? '',
                      style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark),
                    ),
                  ),
                ),
                // Favorito
                Positioned(
                  right: 12,
                  top: 12,
                  child: ValueListenableBuilder<Set<String>>(
                    valueListenable: FavoritesManager.instance.ids,
                    builder: (_, ids, __) {
                      final fav = ids.contains(property.id);
                      return GestureDetector(
                        onTap: () =>
                            FavoritesManager.instance.toggle(property.id),
                        child: Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.92),
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.12),
                                blurRadius: 6,
                              ),
                            ],
                          ),
                          child: Icon(
                            fav ? Icons.favorite : Icons.favorite_border,
                            color: fav ? Colors.red : AppColors.textMuted,
                            size: 20,
                          ),
                        ),
                      );
                    },
                  ),
                ),
                // Logo de la inmobiliaria superpuesto (abajo, sobre la foto)
                if (property.owner?.isAgency ?? false)
                  Positioned(
                    left: 12,
                    bottom: 10,
                    child: _agencyLogo(property.owner!),
                  ),
                // Indicador de fotos (puntos)
                if (images.length > 1)
                  Positioned(
                    bottom: 10,
                    left: 0,
                    right: 0,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < images.length; i++)
                          AnimatedContainer(
                            duration: const Duration(milliseconds: 200),
                            margin: const EdgeInsets.symmetric(horizontal: 2),
                            width: i == _page ? 16 : 6,
                            height: 6,
                            decoration: BoxDecoration(
                              color: i == _page
                                  ? Colors.white
                                  : Colors.white.withValues(alpha: 0.6),
                              borderRadius: BorderRadius.circular(3),
                            ),
                          ),
                      ],
                    ),
                  ),
              ],
            ),

            // Barra de inmobiliaria (con logo a la derecha)
            if (property.owner?.isAgency ?? false)
              Container(
                width: double.infinity,
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: const BoxDecoration(
                  color: Color(0xFFEDF5F0),
                  border: Border(bottom: BorderSide(color: Color(0xFFEAEAED))),
                ),
                child: Text(
                  titleCase(property.owner!.company!),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryDark),
                ),
              ),

            // Contenido
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    formatPrice(property.price) +
                        (property.operation != 'venta' ? ' / mes' : ''),
                    style: const TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        color: AppColors.text),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    property.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.text,
                        height: 1.25),
                  ),
                  if (property.description != null &&
                      property.description!.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      property.description!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textMuted,
                          height: 1.3),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      _spec(Icons.king_bed_outlined, '${property.bedrooms} Habs.'),
                      const SizedBox(width: 16),
                      _spec(Icons.bathtub_outlined,
                          '${property.bathrooms} Baño${property.bathrooms == 1 ? '' : 's'}'),
                      if (property.areaM2 != null) ...[
                        const SizedBox(width: 16),
                        _spec(Icons.straighten, '${_area(property.areaM2!)} m²'),
                      ],
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(
                    [property.neighborhood, property.city]
                        .where((e) => e != null && e.isNotEmpty)
                        .join(', '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        color: AppColors.textMuted, fontSize: 14),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _agencyLogo(Owner owner) {
    return Container(
      width: 70,
      height: 44,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(8),
        color: Colors.white,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: [
          BoxShadow(
              color: Colors.black.withValues(alpha: 0.25), blurRadius: 6),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: (owner.avatarUrl != null && owner.avatarUrl!.isNotEmpty)
          ? CachedNetworkImage(
              imageUrl: owner.avatarUrl!,
              fit: BoxFit.cover,
              errorWidget: (_, __, ___) =>
                  const Icon(Icons.apartment, color: AppColors.primary, size: 20),
            )
          : const Icon(Icons.apartment, color: AppColors.primary, size: 20),
    );
  }

  Widget _featuredBar({
    required Color bg,
    required Color fg,
    required IconData icon,
    required String label,
  }) =>
      Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        color: bg,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: fg),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                color: fg,
                fontSize: 13,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
              ),
            ),
          ],
        ),
      );

  Widget _bubble({required Widget child}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.92),
          borderRadius: BorderRadius.circular(999),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.12),
              blurRadius: 6,
            ),
          ],
        ),
        child: child,
      );

  Widget _spec(IconData icon, String text) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 18, color: AppColors.textMuted),
          const SizedBox(width: 5),
          Text(text,
              style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.text,
                  fontWeight: FontWeight.w500)),
        ],
      );

  String _area(num v) =>
      v == v.roundToDouble() ? v.toInt().toString() : v.toString();
}

/// Tarjeta compacta (lista de favoritos).
class CompactPropertyCard extends StatelessWidget {
  final Property property;
  final VoidCallback onTap;

  const CompactPropertyCard(
      {super.key, required this.property, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final p = property;
    final place = [p.neighborhood, p.city]
        .where((e) => e != null && e.isNotEmpty)
        .join(', ');
    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          boxShadow: AppColors.cardShadow,
        ),
        child: Row(
          children: [
            PropertyThumb(url: p.coverUrl),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // El precio nunca se corta: se reduce si no cabe.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      formatPrice(p.price) +
                          (p.operation != 'venta' ? ' / mes' : ''),
                      style: const TextStyle(
                          fontSize: 17, fontWeight: FontWeight.w800),
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(p.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text(place,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 13, color: AppColors.textMuted)),
                  const SizedBox(height: 5),
                  Text(
                    [
                      '${p.bedrooms} habs.',
                      '${p.bathrooms} baño${p.bathrooms == 1 ? '' : 's'}',
                      if (p.areaM2 != null)
                        '${p.areaM2 == p.areaM2!.roundToDouble() ? p.areaM2!.toInt() : p.areaM2} m²',
                    ].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12.5),
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Quitar de favoritos',
              visualDensity: VisualDensity.compact,
              padding: EdgeInsets.zero,
              onPressed: () => FavoritesManager.instance.toggle(p.id),
              icon: const Icon(Icons.favorite, color: Colors.red),
            ),
          ],
        ),
      ),
    );
  }
}

/// Miniatura redondeada de la foto principal.
class PropertyThumb extends StatelessWidget {
  final String? url;
  const PropertyThumb({super.key, required this.url});

  @override
  Widget build(BuildContext context) {
    Widget empty() => Container(
        color: const Color(0xFFEDF5F0),
        child: const Icon(Icons.home, color: AppColors.textMuted));
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: SizedBox(
        width: MediaQuery.sizeOf(context).width < 360 ? 84 : 104,
        height: 96,
        child: url == null
            ? empty()
            : CachedNetworkImage(
                imageUrl: url!,
                fit: BoxFit.cover,
                placeholder: (_, __) =>
                    Container(color: const Color(0xFFEDF5F0)),
                errorWidget: (_, __, ___) => empty(),
              ),
      ),
    );
  }
}
