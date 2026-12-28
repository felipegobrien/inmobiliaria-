import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme.dart';

/// Símbolo de Ercada: una C en forma de pin que abraza una e.
class ErcadaMark extends StatelessWidget {
  final double size;
  final Color pinColor;
  final Color letterColor;

  const ErcadaMark({
    super.key,
    this.size = 28,
    this.pinColor = Colors.white,
    this.letterColor = AppColors.accent,
  });

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(size),
    painter: _MarkPainter(pinColor, letterColor),
  );
}

Paint _stroke(Color color) => Paint()
  ..color = color
  ..style = PaintingStyle.stroke
  ..strokeWidth = 10
  ..strokeCap = StrokeCap.round
  ..strokeJoin = StrokeJoin.round;

class _MarkPainter extends CustomPainter {
  final Color pin;
  final Color letter;
  _MarkPainter(this.pin, this.letter);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    canvas.drawPath(
      Path()
        ..moveTo(78, 19.3)
        ..arcToPoint(
          const Offset(18, 58),
          radius: const Radius.circular(36),
          clockwise: false,
        )
        ..cubicTo(26, 74, 40, 85, 50, 95)
        ..cubicTo(57, 88, 65, 81, 72, 71),
      _stroke(pin),
    );
    canvas.drawPath(
      Path()
        ..moveTo(35, 43)
        ..lineTo(65, 43)
        ..arcToPoint(
          const Offset(60, 54),
          radius: const Radius.circular(15),
          largeArc: true,
          clockwise: false,
        ),
      _stroke(letter),
    );
  }

  @override
  bool shouldRepaint(_MarkPainter old) =>
      old.pin != pin || old.letter != letter;
}

/// Nombre "ercada" dibujado con los mismos trazos del símbolo.
class ErcadaWordmark extends StatelessWidget {
  final double height;
  final Color color;

  const ErcadaWordmark({
    super.key,
    this.height = 24,
    this.color = Colors.white,
  });

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Ercada',
    child: CustomPaint(
      size: Size(height * 273 / 66, height),
      painter: _WordPainter(color),
    ),
  );
}

class _WordPainter extends CustomPainter {
  final Color color;
  _WordPainter(this.color);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.height / 66);
    final paint = _stroke(color);
    const y = 43.0;
    const r = 16.5;
    Rect bowl(double x) => Rect.fromCircle(center: Offset(x, y), radius: r);

    // e
    canvas.drawPath(
      Path()
        ..moveTo(24 - r, y)
        ..lineTo(24 + r, y)
        ..arcTo(bowl(24), 0, -math.pi * 1.72, false),
      paint,
    );
    // r
    canvas.drawPath(
      Path()
        ..moveTo(59, 60)
        ..lineTo(59, y)
        ..arcToPoint(const Offset(74, 27), radius: const Radius.circular(16)),
      paint,
    );
    // c
    canvas.drawArc(bowl(104), -math.pi / 4, -math.pi * 1.5, false, paint);
    // a, d, a
    for (final (x, top) in const [(147.0, 26.5), (199.0, 5.0), (251.0, 26.5)]) {
      canvas.drawCircle(Offset(x, y), r, paint);
      canvas.drawLine(Offset(x + r, top), Offset(x + r, 60), paint);
    }
  }

  @override
  bool shouldRepaint(_WordPainter old) => old.color != color;
}

/// Título de barra superior acompañado del símbolo.
class BrandTitle extends StatelessWidget {
  final String text;
  const BrandTitle(this.text, {super.key});

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      const ErcadaMark(size: 28),
      const SizedBox(width: 9),
      Flexible(child: Text(text, overflow: TextOverflow.ellipsis)),
    ],
  );
}

/// Cabecera verde con esquinas inferiores redondeadas.
class BrandHeader extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;

  const BrandHeader({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.fromLTRB(16, 12, 16, 18),
  });

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    decoration: const BoxDecoration(
      color: AppColors.primary,
      borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
    ),
    child: SafeArea(
      bottom: false,
      child: Padding(padding: padding, child: child),
    ),
  );
}
