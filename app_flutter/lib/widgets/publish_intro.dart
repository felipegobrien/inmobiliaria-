import 'package:flutter/material.dart';
import '../models/property.dart';
import '../theme.dart';

/// Presentación de "Publicar" para quien no ha iniciado sesión.
class PublishIntro extends StatelessWidget {
  const PublishIntro({super.key, required this.onStart, this.featured});

  /// Lleva a crear cuenta o ingresar.
  final VoidCallback onStart;
  final Plan? featured;

  static const _steps = [
    ('Crea tu cuenta gratis', 'Solo necesitas tu nombre, un correo y una contraseña.'),
    ('Elige Gratis', 'O destaca tu inmueble, si quieres que aparezca antes.'),
    ('Completa los datos y las fotos', 'Precio, ubicación, habitaciones y fotos con buena luz.'),
    ('Publica', 'Tu inmueble queda visible y los interesados te contactan directo.'),
  ];

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Container(
          padding: const EdgeInsets.all(22),
          decoration: BoxDecoration(
            color: AppColors.primary,
            borderRadius: BorderRadius.circular(24),
            boxShadow: AppColors.cardShadow,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.accent,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Text('Gratis por 30 días',
                    style: TextStyle(
                        color: AppColors.text,
                        fontSize: 13,
                        fontWeight: FontWeight.w800)),
              ),
              const SizedBox(height: 14),
              const Text('Publica tu inmueble gratis',
                  style: TextStyle(
                      color: Colors.white,
                      fontSize: 27,
                      height: 1.15,
                      fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              const Text(
                  'Vende o arrienda tu casa, apartamento o local. No pagas por publicar ni te pedimos tarjeta.',
                  style: TextStyle(color: Colors.white, height: 1.4)),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: onStart,
                  style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.accent,
                      foregroundColor: AppColors.text),
                  child: const Text('Publicar gratis'),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 26),
        _title('Cómo publicar'),
        for (var i = 0; i < _steps.length; i++) _step(i + 1, _steps[i]),
        const SizedBox(height: 14),
        _title('Cuánto cuesta'),
        _price('Publicación normal', 'Gratis',
            'Visible 30 días en la búsqueda y en el mapa.', true),
        _price(
            'Destacado, si quieres',
            featured == null ? 'Opcional' : formatPrice(featured!.price),
            'Aparece antes que los normales, con etiqueta "Destacado" por ${featured?.durationDays ?? 30} días.',
            false),
      ],
    );
  }

  Widget _title(String t) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Text(t,
            style: const TextStyle(
                color: AppColors.text,
                fontSize: 19,
                fontWeight: FontWeight.w800)),
      );

  Widget _step(int n, (String, String) s) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CircleAvatar(
              radius: 17,
              backgroundColor: AppColors.primary,
              child: Text('$n',
                  style: const TextStyle(
                      color: Colors.white, fontWeight: FontWeight.w800)),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s.$1,
                      style: const TextStyle(
                          color: AppColors.text,
                          fontSize: 16,
                          fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  Text(s.$2,
                      style: const TextStyle(
                          color: AppColors.textMuted, height: 1.35)),
                ],
              ),
            ),
          ],
        ),
      );

  Widget _price(String name, String price, String detail, bool main) =>
      Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(22),
          border: main ? Border.all(color: AppColors.primary, width: 2) : null,
          boxShadow: AppColors.cardShadow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name,
                style: const TextStyle(
                    color: AppColors.text, fontWeight: FontWeight.w700)),
            const SizedBox(height: 2),
            Text(price,
                style: TextStyle(
                    color: main ? AppColors.primary : AppColors.text,
                    fontSize: 25,
                    fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            Text(detail,
                style:
                    const TextStyle(color: AppColors.textMuted, height: 1.35)),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: onStart,
                style: main
                    ? null
                    : ElevatedButton.styleFrom(
                        backgroundColor: AppColors.accent,
                        foregroundColor: AppColors.text),
                child: Text(main ? 'Empezar gratis' : 'Elegir Destacado'),
              ),
            ),
          ],
        ),
      );
}
