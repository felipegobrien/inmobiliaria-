import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/supabase_service.dart';
import '../theme.dart';
import '../widgets/brand.dart';

/// La inmobiliaria conecta su propio dominio, paso a paso.
class AgencyDomainScreen extends StatefulWidget {
  const AgencyDomainScreen({super.key});

  @override
  State<AgencyDomainScreen> createState() => _AgencyDomainScreenState();
}

class _AgencyDomainScreenState extends State<AgencyDomainScreen> {
  Map<String, dynamic>? _data;
  String? _error;
  bool _busy = false, _checked = false;
  Timer? _timer;
  final _input = TextEditingController();

  @override
  void initState() {
    super.initState();
    _run({'action': 'status'});
    // Mientras la persona espera aquí, se revisa solo cada 30 segundos.
    _timer = Timer.periodic(const Duration(seconds: 30), (_) async {
      if (_busy || _data?['status'] != 'pendiente') return;
      try {
        final d = await PropertyService.agencyDomain({'action': 'status'});
        if (mounted && !_busy) setState(() => _data = d);
      } catch (_) {/* se vuelve a intentar en la siguiente */}
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _input.dispose();
    super.dispose();
  }

  Future<void> _run(Map<String, dynamic> body, {bool check = false}) async {
    setState(() {
      _busy = true;
      _error = null;
      _checked = false;
    });
    try {
      final d = await PropertyService.agencyDomain(body);
      if (mounted) {
        setState(() {
          _data = d;
          _checked = check;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = e is String
            ? e
            : 'No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _remove() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('¿Quitar el dominio?'),
        content: const Text(
            'Tu página volverá a su enlace de Ercada y tu dominio dejará de mostrarla.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Cancelar')),
          TextButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Quitar dominio')),
        ],
      ),
    );
    if (yes == true) await _run({'action': 'remove'});
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    return Scaffold(
      appBar: AppBar(title: const BrandTitle('Mi dominio')),
      body: d == null
          ? Center(
              child: _busy
                  ? const CircularProgressIndicator(color: AppColors.primary)
                  : Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_error ?? '', textAlign: TextAlign.center),
                          const SizedBox(height: 16),
                          OutlinedButton(
                              onPressed: () => _run({'action': 'status'}),
                              child: const Text('Reintentar')),
                        ],
                      ),
                    ))
          : SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: d['domain'] == null
                    ? _ask()
                    : d['status'] == 'activo'
                        ? _active(d)
                        : _pending(d),
              ),
            ),
    );
  }

  static const _body = TextStyle(fontSize: 15, height: 1.45);
  static const _muted =
      TextStyle(fontSize: 14, height: 1.4, color: AppColors.textMuted);

  Widget _title(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text(text,
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
      );

  List<Widget> _errorText() => [
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Text(_error!,
                style: const TextStyle(
                    color: AppColors.danger, fontWeight: FontWeight.w600)),
          ),
      ];

  List<Widget> _ask() => [
        _title('Conecta tu dominio'),
        const Text(
            'Si ya compraste un dominio, tu página puede salir ahí en vez del enlace de Ercada.',
            style: _body),
        const SizedBox(height: 18),
        TextField(
          controller: _input,
          keyboardType: TextInputType.url,
          autocorrect: false,
          maxLength: 120,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
              labelText: 'Tu dominio',
              hintText: 'miinmobiliaria.com',
              counterText: ''),
        ),
        const SizedBox(height: 12),
        ElevatedButton(
          onPressed: _busy || _input.text.trim().isEmpty
              ? null
              : () {
                  FocusScope.of(context).unfocus();
                  _run({'action': 'save', 'domain': _input.text});
                },
          child: Text(_busy ? 'Conectando…' : 'Continuar'),
        ),
        ..._errorText(),
        const SizedBox(height: 18),
        const Text(
            '¿Ya tienes una página en ese dominio? Para no perderla, conecta uno como inmuebles.miinmobiliaria.com.',
            style: _muted),
      ];

  List<Widget> _pending(Map<String, dynamic> d) => [
        _title('Conecta ${d['domain']}'),
        const Text(
            '1. Entra a la página donde compraste el dominio y busca DNS o Zona DNS.',
            style: _body),
        const SizedBox(height: 8),
        const Text(
            '2. Agrega estos registros tal como están. Si ya hay uno de tipo A, AAAA o CNAME con el mismo nombre, bórralo o cámbialo por este.',
            style: _body),
        const SizedBox(height: 14),
        ..._records(d['records'] as List),
        const Text('No toques los registros MX: son los de tu correo.',
            style: _muted),
        const SizedBox(height: 14),
        const Text(
            'Suele tardar unos minutos, a veces unas horas. Puedes cerrar la app: lo revisamos solos y te avisamos por correo cuando funcione.',
            style: _body),
        ..._errorText(),
        if (_checked && _error == null)
          const Padding(
            padding: EdgeInsets.only(top: 14),
            child: Text(
                'Todavía no vemos los registros. Si ya los agregaste, espera unos minutos.',
                style: TextStyle(
                    color: Color(0xFF92400E), fontWeight: FontWeight.w600)),
          ),
        const SizedBox(height: 18),
        ElevatedButton(
          onPressed:
              _busy ? null : () => _run({'action': 'status'}, check: true),
          child: Text(_busy ? 'Revisando…' : 'Revisar ahora'),
        ),
        const SizedBox(height: 10),
        OutlinedButton(
          onPressed: _busy ? null : _remove,
          style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 14)),
          child: const Text('Usar otro dominio'),
        ),
      ];

  List<Widget> _active(Map<String, dynamic> d) {
    final missing =
        (d['records'] as List).where((r) => r['ok'] != true).toList();
    return [
      _title('Tu dominio ya funciona'),
      Text('${d['domain']}',
          style: const TextStyle(
              fontSize: 19,
              fontWeight: FontWeight.w700,
              color: AppColors.primaryDark)),
      const SizedBox(height: 8),
      const Text(
          'Es el enlace que ahora ven tus clientes. El de Ercada también sigue funcionando.',
          style: _body),
      const SizedBox(height: 16),
      if (missing.isNotEmpty) ...[
        const Text('Para que también abra con www, agrega este registro:',
            style: _body),
        const SizedBox(height: 12),
        ..._records(missing),
      ],
      ElevatedButton(
        onPressed: () => launchUrl(Uri.parse('https://${d['domain']}'),
            mode: LaunchMode.externalApplication),
        child: const Text('Abrir mi página'),
      ),
      ..._errorText(),
      const SizedBox(height: 10),
      OutlinedButton(
        onPressed: _busy ? null : _remove,
        style: OutlinedButton.styleFrom(
            padding: const EdgeInsets.symmetric(vertical: 14)),
        child: const Text('Quitar dominio'),
      ),
    ];
  }

  List<Widget> _records(List records) => [
        for (final r in records)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.fromLTRB(14, 12, 6, 6),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text('Tipo ${r['type']}',
                          style: const TextStyle(
                              fontSize: 16, fontWeight: FontWeight.w800)),
                    ),
                    Container(
                      margin: const EdgeInsets.only(right: 8),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 4),
                      decoration: BoxDecoration(
                        color: r['ok'] == true
                            ? AppColors.soft
                            : const Color(0xFFFEF3C7),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(r['ok'] == true ? 'Listo' : 'Falta',
                          style: const TextStyle(
                              fontSize: 12, fontWeight: FontWeight.w700)),
                    ),
                  ],
                ),
                _copyRow('Nombre', '${r['name']}'),
                _copyRow('Valor', '${r['value']}'),
              ],
            ),
          ),
      ];

  Widget _copyRow(String label, String value) => Row(
        children: [
          SizedBox(width: 62, child: Text(label, style: _muted)),
          Expanded(
            child: Text(value,
                style: const TextStyle(
                    fontSize: 15, fontWeight: FontWeight.w600)),
          ),
          IconButton(
            tooltip: 'Copiar ${label.toLowerCase()}',
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: value));
              if (!mounted) return;
              ScaffoldMessenger.of(context)
                ..hideCurrentSnackBar()
                ..showSnackBar(SnackBar(content: Text('$label copiado')));
            },
            icon: const Icon(Icons.copy, size: 20, color: AppColors.primary),
          ),
        ],
      );
}
