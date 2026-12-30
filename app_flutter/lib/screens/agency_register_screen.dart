import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show PostgrestException;
import '../theme.dart';
import '../services/supabase_service.dart';
import '../widgets/brand.dart';
import 'crop_screen.dart';

class AgencyRegisterScreen extends StatefulWidget {
  const AgencyRegisterScreen({super.key});

  @override
  State<AgencyRegisterScreen> createState() => _AgencyRegisterScreenState();
}

class _AgencyRegisterScreenState extends State<AgencyRegisterScreen> {
  final _company = TextEditingController();
  final _nit = TextEditingController();
  final _phone = TextEditingController();
  final _city = TextEditingController();
  final _desc = TextEditingController();
  final _web = TextEditingController();
  Uint8List? _logo;
  bool _sending = false;
  bool _loading = true;
  bool _failed = false;
  Map<String, dynamic>? _request;

  String? get _status => _request?['status'] as String?;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_company, _nit, _phone, _city, _desc, _web]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final request = await PropertyService.myAgencyRequest();
      final contact = await PropertyService.myContact();
      if (!mounted) return;
      setState(() {
        _request = request;
        _loading = false;
        _failed = false;
        if (_phone.text.isEmpty) _phone.text = contact?.phone ?? '';
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _failed = true;
        });
      }
    }
  }

  void _msg(String text) => ScaffoldMessenger.of(context)
      .showSnackBar(SnackBar(content: Text(text)));

  String? _text(TextEditingController c) =>
      c.text.trim().isEmpty ? null : c.text.trim();

  Future<void> _pickLogo() async {
    final picked = await ImagePicker()
        .pickImage(source: ImageSource.gallery, imageQuality: 85);
    if (picked == null) return;
    final original = await picked.readAsBytes();
    if (!mounted) return;
    final cropped = await Navigator.push<Uint8List>(
      context,
      MaterialPageRoute(builder: (_) => CropScreen(image: original)),
    );
    if (cropped != null && mounted) setState(() => _logo = cropped);
  }

  Future<void> _submit() async {
    if (_text(_company) == null || _text(_city) == null) {
      _msg('Escribe el nombre de la inmobiliaria y la ciudad.');
      return;
    }
    if (_phone.text.replaceAll(RegExp(r'\D'), '').length < 7) {
      _msg('Escribe un WhatsApp o teléfono válido.');
      return;
    }
    setState(() => _sending = true);
    try {
      final user = supabase.auth.currentUser;
      final logo = _logo;
      final logoUrl = logo == null || user == null
          ? null
          : await PropertyService.uploadImage(user.id, logo, 'jpg');
      await PropertyService.createAgencyRequest(
        company: _company.text.trim(),
        nit: _text(_nit),
        phone: _phone.text.trim(),
        city: _text(_city),
        description: _text(_desc),
        website: _text(_web),
        logoUrl: logoUrl,
      );
      await _load();
    } on PostgrestException catch (e) {
      // P0001: mensaje escrito para el usuario en la base de datos.
      if (mounted) {
        _msg(e.code == 'P0001'
            ? e.message
            : 'No pudimos enviar la solicitud. Inténtalo de nuevo.');
      }
    } catch (_) {
      if (mounted) _msg('No pudimos enviar la solicitud. Revisa tu conexión.');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const BrandTitle('Mi inmobiliaria')),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.primary))
          : _failed
              ? _message(
                  'No pudimos cargar tu registro',
                  'Revisa tu conexión e inténtalo de nuevo.',
                  'Reintentar', () {
                  setState(() => _loading = true);
                  _load();
                })
              : _status == 'pendiente'
                  ? _pending()
                  : _status == 'aprobada'
                      ? _message(
                          'Tu inmobiliaria está activa',
                          'Encuentra tu panel en Mi cuenta.',
                          'Entendido',
                          () => Navigator.pop(context))
                      : _form(),
    );
  }

  Widget _message(String title, String text, String action, VoidCallback go) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        Text(title,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Text(text, style: const TextStyle(color: AppColors.textMuted)),
        const SizedBox(height: 20),
        ElevatedButton(onPressed: go, child: Text(action)),
      ],
    );
  }

  Widget _pending() {
    Widget step(IconData icon, Color color, String text, {bool bold = true}) =>
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Row(children: [
            Icon(icon, color: color, size: 28),
            const SizedBox(width: 12),
            Expanded(
              child: Text(text,
                  style: TextStyle(
                      fontSize: 16,
                      fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
                      color: bold ? AppColors.text : AppColors.textMuted)),
            ),
          ]),
        );
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const Text('Estamos revisando tu solicitud',
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text(_request?['company'] as String? ?? '',
            style: const TextStyle(color: AppColors.textMuted)),
        const SizedBox(height: 24),
        step(Icons.check_circle, AppColors.primary, 'Solicitud recibida'),
        step(Icons.schedule, const Color(0xFFD97706), 'En revisión'),
        step(Icons.circle_outlined, AppColors.textMuted, 'Cuenta activa',
            bold: false),
        const SizedBox(height: 4),
        const Text(
          'Vuelve a esta pantalla para ver el estado. Mientras tanto puedes subir tus inmuebles gratis.',
          style: TextStyle(color: AppColors.textMuted),
        ),
        const SizedBox(height: 20),
        ElevatedButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Entendido'),
        ),
      ],
    );
  }

  Widget _form() {
    final logo = _logo;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFECFDF5),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFA7F3D0)),
          ),
          child: Text(
            _status == 'rechazada'
                ? 'No pudimos aprobar tu solicitud anterior. Revisa los datos y envíala de nuevo.'
                : 'Reúne tus inmuebles en una página propia. Tus clientes verán el nombre, el logo y el WhatsApp.',
            style: const TextStyle(fontSize: 13, color: Color(0xFF065F46)),
          ),
        ),
        const SizedBox(height: 18),
        Row(children: [
          Container(
            width: 100,
            height: 66,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: const Color(0xFFF1F1F3),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: logo == null
                ? const Icon(Icons.apartment, color: AppColors.primary)
                : Image.memory(logo, fit: BoxFit.cover),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: _sending ? null : _pickLogo,
                child: Text(
                    logo == null ? 'Subir logo (opcional)' : 'Cambiar logo'),
              ),
            ),
          ),
        ]),
        const SizedBox(height: 14),
        _field('Nombre de la inmobiliaria *', _company),
        _field('WhatsApp *', _phone, keyboard: TextInputType.phone),
        _field('Ciudad *', _city),
        _field('NIT (opcional)', _nit),
        _field('Página web (opcional)', _web, keyboard: TextInputType.url),
        _field('Sobre la inmobiliaria (opcional)', _desc, lines: 3),
        const SizedBox(height: 20),
        ElevatedButton(
          onPressed: _sending ? null : _submit,
          child: Text(_sending ? 'Enviando…' : 'Enviar solicitud'),
        ),
      ],
    );
  }

  Widget _field(String label, TextEditingController c,
      {TextInputType? keyboard, int lines = 1}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        controller: c,
        keyboardType: keyboard,
        maxLines: lines,
        decoration: InputDecoration(labelText: label),
      ),
    );
  }
}
