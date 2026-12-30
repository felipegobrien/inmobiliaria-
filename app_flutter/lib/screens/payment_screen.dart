import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models/property.dart';
import '../services/payment_service.dart';
import '../theme.dart';
import '../widgets/brand.dart';

const _qr = 'BANCOLOMBIA_QR';
const _bancolombia = 'BANCOLOMBIA_TRANSFER';
const _labels = {
  _bancolombia: ('Bancolombia', 'Entras a tu cuenta y apruebas el pago'),
  'PSE': ('PSE', 'Débito desde cualquier banco'),
  'CARD': ('Tarjeta', 'Crédito o débito'),
};

/// Paga el plan Destacado de un inmueble ya publicado.
/// Devuelve true cuando Wompi confirma el pago.
class PaymentScreen extends StatefulWidget {
  final String propertyId;
  const PaymentScreen({super.key, required this.propertyId});

  @override
  State<PaymentScreen> createState() => _PaymentScreenState();
}

class _PaymentScreenState extends State<PaymentScreen> {
  PayConfig? _cfg;
  String? _error;
  bool _accepted = false;
  bool _busy = false;
  String? _open; // medio desplegado

  // Pago en curso
  String? _method;
  String? _reference;
  PayState? _state;
  String? _qrImage;
  String? _bankUrl;
  Timer? _timer;

  final _qrKey = GlobalKey();
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _doc = TextEditingController();
  final _card = TextEditingController();
  final _expiry = TextEditingController();
  final _cvc = TextEditingController();
  String _docType = 'CC';
  String? _bank;
  int _installments = 1;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    for (final c in [_name, _phone, _doc, _card, _expiry, _cvc]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final c = await PaymentService.config();
      if (mounted) setState(() => _cfg = c);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _pay(String method) async {
    if (method != _qr &&
        method != _bancolombia &&
        !_form.currentState!.validate()) {
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final body = <String, dynamic>{
        'propertyId': widget.propertyId,
        'method': method,
        'accepted': _accepted,
      };
      if (method == 'PSE') {
        body['fullName'] = _name.text.trim();
        body['phone'] = _phone.text.trim();
        body['pse'] = {
          'bank': _bank,
          'docType': _docType,
          'docNumber': _doc.text.trim(),
        };
      } else if (method == 'CARD') {
        body['cardToken'] = await PaymentService.tokenizeCard(_cfg!,
            number: _card.text,
            holder: _name.text,
            expiry: _expiry.text,
            cvc: _cvc.text);
        body['installments'] = _installments;
      }
      final p = await PaymentService.create(body);
      if (!mounted) return;
      _method = method;
      _reference = p.reference;
      _update(p.state);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // Guarda el estado y, mientras esté pendiente, vuelve a preguntar.
  void _update(PayState s) {
    final toBank = _bankUrl == null && s.bankUrl != null && !s.approved;
    setState(() {
      _state = s;
      _qrImage = s.qrImage ?? _qrImage;
      _bankUrl = s.bankUrl ?? _bankUrl;
    });
    if (toBank) _openBank();
    if (!s.approved && !s.failed) _schedule();
  }

  void _schedule() {
    _timer?.cancel();
    _timer = Timer(const Duration(seconds: 3), () async {
      final ref = _reference;
      if (ref == null) return;
      try {
        final s = await PaymentService.status(ref);
        if (mounted && ref == _reference) _update(s);
      } catch (_) {
        if (mounted && ref == _reference) _schedule(); // sin red: reintenta
      }
    });
  }

  Future<void> _openBank() async {
    final url = _bankUrl;
    if (url != null) await _launch(url);
  }

  Future<void> _launch(String url) async {
    try {
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudo abrir el enlace.');
    }
  }

  void _retry() {
    _timer?.cancel();
    setState(() {
      _method = _reference = _qrImage = _bankUrl = _error = null;
      _state = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = _state;
    return Scaffold(
      appBar: AppBar(title: const BrandTitle('Destacar inmueble')),
      body: SafeArea(
        child: ListView(
          key: ValueKey(s?.status), // cada paso empieza arriba
          padding: const EdgeInsets.all(20),
          children: s != null
              ? _progress(s)
              : _cfg != null
                  ? _choose(_cfg!)
                  : _error != null
                      ? _unavailable()
                      : const [
                          SizedBox(height: 80),
                          Center(
                              child: CircularProgressIndicator(
                                  color: AppColors.primary)),
                        ],
        ),
      ),
    );
  }

  Widget _title(String t) => Text(t,
      style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800));

  Widget _text(String t) => Padding(
        padding: const EdgeInsets.only(top: 6, bottom: 16),
        child: Text(t,
            style: const TextStyle(color: AppColors.textMuted, height: 1.4)),
      );

  List<Widget> _unavailable() => [
        _title('No se puede pagar ahora'),
        _text(
            '$_error Tu inmueble sigue publicado gratis y puedes destacarlo después.'),
        ElevatedButton(
          onPressed: () => Navigator.pop(context, false),
          child: const Text('Entendido'),
        ),
      ];

  List<Widget> _progress(PayState s) {
    if (s.approved) {
      return [
        const Icon(Icons.check_circle, size: 72, color: AppColors.primary),
        const SizedBox(height: 12),
        _title('¡Pago aprobado!'),
        _text('Tu inmueble ya está destacado en Ercada.'),
        ElevatedButton(
          onPressed: () => Navigator.pop(context, true),
          child: const Text('Listo'),
        ),
      ];
    }
    if (s.failed) {
      return [
        _title('El pago no se completó'),
        _text(
            'Tu inmueble sigue publicado gratis. Puedes intentar otra vez o usar otro medio de pago.'),
        ElevatedButton(
            onPressed: _retry, child: const Text('Intentar de nuevo')),
      ];
    }
    final bank = _method == 'PSE' || _method == _bancolombia;
    return [
      _title(_method == _qr
          ? 'Escanea y paga'
          : bank
              ? 'Termina el pago en tu banco'
              : 'Confirmando tu pago…'),
      _text('Esta pantalla se actualiza sola cuando se confirme el pago.'),
      if (_method == _qr && _qrImage != null) ..._qrView(_qrImage!),
      if ((_method == _qr && _qrImage == null) ||
          (bank && _bankUrl == null) ||
          _method == 'CARD')
        const Padding(
          padding: EdgeInsets.all(32),
          child: Center(
              child: CircularProgressIndicator(color: AppColors.primary)),
        ),
      if (bank && _bankUrl != null)
        ElevatedButton(
            onPressed: _openBank, child: const Text('Abrir mi banco')),
      TextButton(
          onPressed: _retry, child: const Text('Usar otro medio de pago')),
    ];
  }

  // Se comparte como PNG: los bancos no aceptan imágenes SVG.
  Future<void> _shareQr() async {
    final box =
        _qrKey.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final img = await box.toImage(pixelRatio: 4);
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    await SharePlus.instance.share(ShareParams(files: [
      XFile.fromData(data!.buffer.asUint8List(), mimeType: 'image/png')
    ], fileNameOverrides: [
      'qr-ercada.png'
    ]));
  }

  List<Widget> _qrView(String image) {
    final bytes = base64Decode(image.split(',').last.trim());
    return [
      Center(
        child: Container(
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            boxShadow: AppColors.cardShadow,
          ),
          child: RepaintBoundary(
            key: _qrKey,
            child: Container(
              color: Colors.white,
              padding: const EdgeInsets.all(8),
              child: image.startsWith('data:image/svg')
                  ? SvgPicture.memory(bytes,
                      width: 300,
                      height: 300,
                      semanticsLabel: 'Código QR para pagar')
                  : Image.memory(bytes,
                      width: 300,
                      height: 300,
                      gaplessPlayback: true,
                      semanticLabel: 'Código QR para pagar'),
            ),
          ),
        ),
      ),
      const SizedBox(height: 14),
      if (_cfg != null)
        Center(child: _title(formatPrice(_cfg!.price))),
      _text(
          'Guarda la imagen y súbela en la app de tu banco, en la opción de pagar con QR. También puedes escanearla desde otro celular.'),
      ElevatedButton.icon(
        onPressed: _shareQr,
        icon: const Icon(Icons.download),
        label: const Text('Guardar o compartir QR'),
      ),
    ];
  }

  List<Widget> _choose(PayConfig cfg) {
    final ready = _accepted && !_busy;
    return [
      _title('Destaca tu inmueble'),
      _text(
          'Aparece de primero durante 30 días. Pago único de ${formatPrice(cfg.price)}.'),
      if (cfg.test)
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFFFEF3C7),
            borderRadius: BorderRadius.circular(12),
          ),
          child: const Text('Modo de pruebas: no se cobra dinero real.',
              style: TextStyle(color: Color(0xFF78350F))),
        ),
      CheckboxListTile(
        value: _accepted,
        onChanged: (v) => setState(() => _accepted = v ?? false),
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        activeColor: AppColors.primary,
        title: const Text(
            'Acepto los términos de Wompi y el tratamiento de mis datos personales.',
            style: TextStyle(fontSize: 14)),
      ),
      Wrap(children: [
        TextButton(
            onPressed: () => _launch(cfg.terms),
            child: const Text('Ver términos')),
        TextButton(
            onPressed: () => _launch(cfg.dataTerms),
            child: const Text('Ver uso de datos')),
      ]),
      const SizedBox(height: 8),
      if (cfg.methods.contains(_qr)) _qrCard(ready),
      if (_error != null)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Text(_error!, style: const TextStyle(color: Colors.red)),
        ),
      const Text('Otros medios de pago',
          style: TextStyle(fontWeight: FontWeight.w700)),
      const SizedBox(height: 10),
      for (final m in cfg.methods)
        if (_labels.containsKey(m)) _methodCard(cfg, m, ready),
      TextButton(
        onPressed: () => Navigator.pop(context, false),
        child: const Text('Ahora no, dejarlo gratis'),
      ),
    ];
  }

  Widget _qrCard(bool ready) => Container(
        margin: const EdgeInsets.only(bottom: 20),
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: AppColors.primary,
          borderRadius: BorderRadius.circular(22),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Recomendado',
                style: TextStyle(
                    color: AppColors.accent, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            const Text('Paga con código QR',
                style: TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            const Text('Desde la app de tu banco, sin escribir datos.',
                style: TextStyle(color: Colors.white)),
            const SizedBox(height: 14),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.accent,
                foregroundColor: AppColors.text,
                disabledBackgroundColor: const Color(0xFFCFE5DC),
                disabledForegroundColor: AppColors.textMuted,
              ),
              onPressed: ready ? () => _pay(_qr) : null,
              icon: const Icon(Icons.qr_code_2),
              label: Text(_accepted ? 'Generar QR' : 'Acepta los términos'),
            ),
          ],
        ),
      );

  Widget _methodCard(PayConfig cfg, String m, bool ready) {
    final (name, hint) = _labels[m]!;
    final open = _open == m;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Material(
        type: MaterialType.transparency,
        child: Column(children: [
          ListTile(
            title: Text(name,
                style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text(hint),
            trailing: Icon(open ? Icons.expand_less : Icons.expand_more),
            onTap: () => setState(() => _open = open ? null : m),
          ),
          if (open)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              child: Form(
                key: _form,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (m == 'PSE') ..._pseFields(cfg),
                    if (m == 'CARD') ..._cardFields(),
                    ElevatedButton(
                      onPressed: ready ? () => _pay(m) : null,
                      child: Text(_busy ? 'Conectando…' : 'Pagar con $name'),
                    ),
                  ],
                ),
              ),
            ),
        ]),
      ),
    );
  }

  Widget _field(TextEditingController c, String label, RegExp ok,
          {TextInputType? type, bool hidden = false}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextFormField(
          controller: c,
          keyboardType: type,
          obscureText: hidden,
          decoration: InputDecoration(labelText: label),
          validator: (v) =>
              ok.hasMatch((v ?? '').trim()) ? null : 'Revisa este dato',
        ),
      );

  List<Widget> _pseFields(PayConfig cfg) => [
        DropdownButtonFormField<String>(
          value: _bank,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Banco'),
          items: [
            for (final b in cfg.banks)
              DropdownMenuItem(
                  value: b.code,
                  child: Text(b.name, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: (v) => _bank = v,
          validator: (v) => v == null ? 'Elige tu banco' : null,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _docType,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Tipo de documento'),
          items: const [
            DropdownMenuItem(value: 'CC', child: Text('Cédula')),
            DropdownMenuItem(value: 'CE', child: Text('Cédula de extranjería')),
            DropdownMenuItem(value: 'NIT', child: Text('NIT')),
          ],
          onChanged: (v) => _docType = v!,
        ),
        const SizedBox(height: 12),
        _field(_doc, 'Número de documento', RegExp(r'^[0-9A-Za-z]{4,15}$')),
        _field(_name, 'Nombre completo', RegExp(r'^.{5,}$')),
        _field(_phone, 'Celular', RegExp(r'^\d{10}$'),
            type: TextInputType.phone),
      ];

  List<Widget> _cardFields() => [
        _field(_card, 'Número de la tarjeta', RegExp(r'^[0-9 ]{13,23}$'),
            type: TextInputType.number),
        _field(_name, 'Nombre en la tarjeta', RegExp(r'^.{5,}$')),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
              child: _field(_expiry, 'MM/AA',
                  RegExp(r'^(0[1-9]|1[0-2])/\d{2}$'),
                  type: TextInputType.datetime)),
          const SizedBox(width: 12),
          Expanded(
              child: _field(_cvc, 'CVC', RegExp(r'^\d{3,4}$'),
                  type: TextInputType.number, hidden: true)),
        ]),
        DropdownButtonFormField<int>(
          value: _installments,
          decoration: const InputDecoration(labelText: 'Cuotas'),
          items: [
            for (final n in const [1, 2, 3, 6, 12])
              DropdownMenuItem(value: n, child: Text('$n')),
          ],
          onChanged: (v) => _installments = v!,
        ),
        const SizedBox(height: 12),
      ];
}
