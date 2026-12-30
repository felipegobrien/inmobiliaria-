import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'supabase_service.dart';

class PayException implements Exception {
  final String message;
  PayException(this.message);
  @override
  String toString() => message;
}

class PayConfig {
  final bool test;
  final String apiUrl, publicKey, terms, dataTerms;
  final int price;
  final List<String> methods;
  final List<({String code, String name})> banks;

  PayConfig.fromJson(Map<String, dynamic> j)
      : test = j['test'] == true,
        apiUrl = j['apiUrl'] as String,
        publicKey = j['publicKey'] as String,
        terms = j['terms'] as String? ?? '',
        dataTerms = j['dataTerms'] as String? ?? '',
        price = (j['price'] as num).toInt(),
        methods = List<String>.from(j['methods'] as List),
        banks = [
          for (final b in j['banks'] as List)
            if (b['code'] != '0')
              (code: b['code'] as String, name: b['name'] as String)
        ];
}

class PayState {
  final String status;
  final String? bankUrl, qrImage;
  PayState.fromJson(Map<String, dynamic> j)
      : status = j['status'] as String,
        bankUrl = j['bankUrl'] as String?,
        qrImage = j['qrImage'] as String?;

  bool get approved => status == 'APPROVED';
  bool get failed => const ['DECLINED', 'VOIDED', 'ERROR'].contains(status);
}

/// Pagos con Wompi. El servidor pone el precio y activa el plan.
class PaymentService {
  static const _unavailable =
      'Los pagos en línea no están disponibles en este momento.';

  static Future<Map<String, dynamic>> _call(
      String action, Map<String, dynamic> body) async {
    try {
      final r = await supabase.functions
          .invoke('wompi', body: {'action': action, ...body});
      return Map<String, dynamic>.from(r.data as Map);
    } on FunctionException catch (e) {
      final d = e.details;
      throw PayException(d is Map && d['error'] is String
          ? d['error'] as String
          : _unavailable);
    } catch (_) {
      throw PayException(_unavailable);
    }
  }

  static Future<PayConfig> config() async =>
      PayConfig.fromJson(await _call('config', {}));

  static Future<({String reference, PayState state})> create(
      Map<String, dynamic> body) async {
    final j = await _call('create', body);
    return (reference: j['reference'] as String, state: PayState.fromJson(j));
  }

  static Future<PayState> status(String reference) async =>
      PayState.fromJson(await _call('status', {'reference': reference}));

  /// La tarjeta va directo a Wompi: nunca pasa por el servidor de Ercada.
  static Future<String> tokenizeCard(
    PayConfig cfg, {
    required String number,
    required String holder,
    required String expiry, // MM/AA
    required String cvc,
  }) async {
    final parts = expiry.split('/');
    try {
      final r = await http.post(
        Uri.parse('${cfg.apiUrl}/tokens/cards'),
        headers: {
          'Authorization': 'Bearer ${cfg.publicKey}',
          'Content-Type': 'application/json',
        },
        body: jsonEncode({
          'number': number.replaceAll(RegExp(r'\D'), ''),
          'cvc': cvc,
          'exp_month': parts.first.trim().padLeft(2, '0'),
          'exp_year': parts.last.trim(),
          'card_holder': holder.trim(),
        }),
      );
      return (jsonDecode(r.body) as Map)['data']['id'] as String;
    } catch (_) {
      throw PayException('Revisa los datos de la tarjeta.');
    }
  }
}
