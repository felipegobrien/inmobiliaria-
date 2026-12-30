import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/supabase_service.dart';
import '../theme.dart';
import '../widgets/brand.dart';

// Mismos temas y colores que la web (apps/web/src/lib/site-theme.ts).
// (id, nombre, descripción, color, muestra foto de portada)
const _themes = [
  ('clasico', 'Clásico', 'Texto y foto lado a lado', 0xFF1D4B8F, true),
  ('portada', 'Portada', 'Foto grande con el buscador encima', 0xFF1C6B47, true),
  ('elegante', 'Elegante', 'Fotos grandes y letra fina', 0xFF6B2545, false),
  ('nocturno', 'Nocturno', 'Fondo oscuro', 0xFFB4432B, false),
  ('vibrante', 'Vibrante', 'Colores fuertes y letra grande', 0xFF5A36D6, true),
  ('catalogo', 'Catálogo', 'Lista compacta con filtros al lado', 0xFF0D5C63,
      false),
];

const _colors = [
  (0xFF1C6B47, 'Verde'),
  (0xFF1D4B8F, 'Azul'),
  (0xFF6B2545, 'Vino'),
  (0xFF0D5C63, 'Turquesa oscuro'),
  (0xFF5A36D6, 'Violeta'),
  (0xFFB4432B, 'Terracota'),
  (0xFF26303A, 'Gris oscuro'),
];

/// La inmobiliaria elige el tema, el color, la portada y los textos de su página.
class AgencySiteScreen extends StatefulWidget {
  /// Perfil de la inmobiliaria (PropertyService.myAgencyProfile).
  final Map<String, dynamic> profile;
  const AgencySiteScreen({super.key, required this.profile});

  @override
  State<AgencySiteScreen> createState() => _AgencySiteScreenState();
}

class _AgencySiteScreenState extends State<AgencySiteScreen> {
  bool _loading = true, _failed = false, _dirty = false, _saving = false;
  String _theme = 'portada';
  String? _color; // null = el del tema
  String? _coverUrl;
  Uint8List? _newCover;
  bool _showSearch = true, _showAbout = true, _showWhatsapp = true;
  final _title = TextEditingController();
  final _intro = TextEditingController();
  final _about = TextEditingController();

  String get _siteUrl => PropertyService.agencySiteUrl(widget.profile);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _title.dispose();
    _intro.dispose();
    _about.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final s = await PropertyService.myAgencySite() ?? const {};
      if (!mounted) return;
      _theme = (s['theme'] as String?) ?? 'portada';
      _color = s['color'] as String?;
      _coverUrl = s['cover_url'] as String?;
      _title.text = (s['title'] as String?) ?? '';
      _intro.text = (s['intro'] as String?) ?? '';
      _about.text =
          (s['about'] as String?) ?? (widget.profile['bio'] as String?) ?? '';
      _showSearch = (s['show_search'] as bool?) ?? true;
      _showAbout = (s['show_about'] as bool?) ?? true;
      _showWhatsapp = (s['show_whatsapp'] as bool?) ?? true;
      setState(() => _loading = false);
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _failed = true;
        });
      }
    }
  }

  void _change(VoidCallback f) => setState(() {
        f();
        _dirty = true;
      });

  void _msg(String text, {SnackBarAction? action}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text), action: action));
  }

  void _open() =>
      launchUrl(Uri.parse(_siteUrl), mode: LaunchMode.externalApplication);

  Future<void> _pickCover() async {
    try {
      final picked = await ImagePicker().pickImage(
          source: ImageSource.gallery, maxWidth: 1920, imageQuality: 85);
      if (picked == null) return;
      final bytes = await picked.readAsBytes();
      if (bytes.length > 5 * 1024 * 1024) {
        _msg('Usa una foto de máximo 5 MB.');
        return;
      }
      if (mounted) _change(() => _newCover = bytes);
    } catch (_) {
      _msg('No pudimos abrir la foto. Prueba con otra.');
    }
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    String? text(TextEditingController c) =>
        c.text.trim().isEmpty ? null : c.text.trim();
    try {
      final cover = _newCover;
      if (cover != null) {
        final png = cover.length > 1 && cover[0] == 0x89 && cover[1] == 0x50;
        _coverUrl = await PropertyService.uploadImage(
            widget.profile['id'] as String, cover, png ? 'png' : 'jpg');
        _newCover = null;
      }
      await PropertyService.saveMyAgencySite({
        'theme': _theme,
        'color': _color,
        'cover_url': _coverUrl,
        'title': text(_title),
        'intro': text(_intro),
        // Vacío a propósito: no volver a mostrar la descripción del perfil.
        'about': _about.text.trim(),
        'show_search': _showSearch,
        'show_about': _showAbout,
        'show_whatsapp': _showWhatsapp,
      });
      if (!mounted) return;
      setState(() {
        _dirty = false;
        _saving = false;
      });
      _msg('Cambios guardados',
          action: SnackBarAction(label: 'Ver página', onPressed: _open));
    } catch (_) {
      if (mounted) setState(() => _saving = false);
      _msg('No pudimos guardar. Revisa tu conexión e inténtalo de nuevo.');
    }
  }

  Future<void> _confirmExit() async {
    final leave = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('¿Salir sin guardar?'),
        content: const Text('Se perderán los cambios que hiciste.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Seguir editando')),
          TextButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Salir sin guardar')),
        ],
      ),
    );
    if (leave == true && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final ready = !_loading && !_failed;
    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (popped, _) {
        if (!popped && !_saving) _confirmExit();
      },
      child: Scaffold(
        appBar: AppBar(title: const BrandTitle('Mi página')),
        body: _loading
            ? const Center(
                child: CircularProgressIndicator(color: AppColors.primary))
            : _failed
                ? _error()
                : AbsorbPointer(absorbing: _saving, child: _form()),
        bottomNavigationBar: !ready
            ? null
            : SafeArea(
                minimum: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _open,
                        style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 16)),
                        child: const Text('Ver página'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: _dirty && !_saving ? _save : null,
                        child: Text(_saving ? 'Guardando…' : 'Guardar'),
                      ),
                    ),
                  ],
                ),
              ),
      ),
    );
  }

  Widget _error() => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                  'No pudimos cargar tu página. Revisa tu conexión e inténtalo de nuevo.',
                  textAlign: TextAlign.center),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: _load, child: const Text('Reintentar')),
            ],
          ),
        ),
      );

  Widget _form() {
    final theme =
        _themes.firstWhere((t) => t.$1 == _theme, orElse: () => _themes[1]);
    final selected = _color?.toLowerCase() ?? _hex(theme.$4);
    final city = ((widget.profile['city'] as String?) ?? '').trim();
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _heading('Tema'),
          for (var i = 0; i < _themes.length; i += 2)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  Expanded(child: _themeTile(_themes[i])),
                  const SizedBox(width: 12),
                  Expanded(child: _themeTile(_themes[i + 1])),
                ],
              ),
            ),
          Text('${theme.$3}.',
              style: const TextStyle(color: AppColors.textMuted)),
          _heading('Color principal'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (value, name) in _colors)
                Semantics(
                  label: name,
                  button: true,
                  selected: selected == _hex(value),
                  child: InkWell(
                    key: ValueKey(name),
                    customBorder: const CircleBorder(),
                    onTap: () => _change(() => _color = _hex(value)),
                    child: Container(
                      width: 48,
                      height: 48,
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(
                            width: 3,
                            color: selected == _hex(value)
                                ? AppColors.text
                                : Colors.transparent),
                      ),
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                            shape: BoxShape.circle, color: Color(value)),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          if (theme.$5) ...[
            _heading('Foto de portada'),
            _cover(),
          ],
          _heading('Título'),
          TextField(
            controller: _title,
            maxLength: 80,
            onChanged: (_) => _change(() {}),
            decoration: const InputDecoration(
                hintText: 'Encuentra tu próximo hogar', counterText: ''),
          ),
          _heading('Texto corto'),
          TextField(
            controller: _intro,
            maxLength: 160,
            maxLines: 2,
            onChanged: (_) => _change(() {}),
            decoration: InputDecoration(
                hintText:
                    'Inmuebles en venta y arriendo${city.isEmpty ? '' : ' en $city'}.',
                counterText: ''),
          ),
          _heading('Nosotros'),
          TextField(
            controller: _about,
            maxLength: 1000,
            minLines: 4,
            maxLines: 8,
            onChanged: (_) => _change(() {}),
            decoration: const InputDecoration(
                hintText: 'Cuenta quiénes son y en qué zonas trabajan.',
                counterText: ''),
          ),
          _heading('Mostrar'),
          _switch('Buscador', _showSearch, (v) => _showSearch = v),
          _switch('Sección Nosotros', _showAbout, (v) => _showAbout = v),
          _switch('Botón de WhatsApp', _showWhatsapp, (v) => _showWhatsapp = v),
        ],
      ),
    );
  }

  static String _hex(int c) =>
      '#${(c & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';

  Widget _heading(String text) => Padding(
        padding: EdgeInsets.only(top: text == 'Tema' ? 0 : 24, bottom: 10),
        child: Text(text,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
      );

  Widget _themeTile((String, String, String, int, bool) t) {
    final on = t.$1 == _theme;
    return Semantics(
      button: true,
      selected: on,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => _change(() => _theme = t.$1),
        child: Column(
          children: [
            Container(
              foregroundDecoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                    width: on ? 3 : 1,
                    color: on ? AppColors.primary : AppColors.border),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: AspectRatio(
                  aspectRatio: 4 / 3,
                  child: Image.asset('assets/temas/${t.$1}.webp',
                      fit: BoxFit.cover, excludeFromSemantics: true),
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(t.$2,
                style: TextStyle(
                    fontWeight: on ? FontWeight.w800 : FontWeight.w500,
                    color: on ? AppColors.primaryDark : AppColors.text)),
          ],
        ),
      ),
    );
  }

  Widget _cover() {
    final url = _coverUrl;
    final image = _newCover != null
        ? Image.memory(_newCover!, fit: BoxFit.cover)
        : url != null
            ? Image.network(url,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) =>
                    const ColoredBox(color: AppColors.soft))
            : null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (image != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: SizedBox(
                  height: 150, width: double.infinity, child: image),
            ),
          )
        else
          const Padding(
            padding: EdgeInsets.only(bottom: 10),
            child: Text('Sin foto de portada usamos la de tu primer inmueble.',
                style: TextStyle(color: AppColors.textMuted)),
          ),
        Wrap(
          spacing: 10,
          children: [
            OutlinedButton.icon(
              onPressed: _pickCover,
              icon: const Icon(Icons.photo_outlined, size: 18),
              label: Text(image == null ? 'Elegir foto' : 'Cambiar foto'),
            ),
            if (image != null)
              TextButton(
                onPressed: () => _change(() {
                  _newCover = null;
                  _coverUrl = null;
                }),
                child: const Text('Quitar'),
              ),
          ],
        ),
      ],
    );
  }

  Widget _switch(String label, bool value, void Function(bool) set) =>
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(label),
        value: value,
        onChanged: (v) => _change(() => set(v)),
      );
}
