using System.Text;
using System.Text.RegularExpressions;
using Canchas.Api.Platform;
using Microsoft.VisualBasic.FileIO;

namespace Canchas.Api.Features.Customers;

public enum ImportStatus { New, Existing, Error }
public record ImportRow(int Line, string Name, string Phone, string Email, string Notes, ImportStatus Status, string Message);

/// <summary>Lee el CSV elegido por el usuario: nombre, teléfono, email y observaciones (cambio pedido, BR-0052 y BR-0053).</summary>
public static partial class CustomerImport
{
    public const int MaxBytes = 5 * 1024 * 1024, MaxRows = 5000;

    [GeneratedRegex(@"^\d+([.,]\d+)?E\+?\d+$", RegexOptions.IgnoreCase)]
    private static partial Regex Scientific();

    public static List<ImportRow> Parse(byte[] file, IEnumerable<string> existingPhones)
    {
        var text = Decode(file);
        var first = text.Split('\n', 2)[0];
        using var csv = new TextFieldParser(new StringReader(text)) { TextFieldType = FieldType.Delimited, HasFieldsEnclosedInQuotes = true };
        csv.SetDelimiters(new[] { ";", ",", "\t" }.MaxBy(d => first.Count(c => c == d[0]))!);

        var phones = new HashSet<string>(existingPhones, StringComparer.OrdinalIgnoreCase);
        var rows = new List<ImportRow>();
        int[] columns = [0, 1, 2, 3];
        var start = true;
        while (!csv.EndOfData)
        {
            var line = (int)csv.LineNumber;
            string[] cells;
            try { cells = csv.ReadFields() ?? []; }
            catch (MalformedLineException) { rows.Add(new(line, "", "", "", "", ImportStatus.Error, "La fila tiene comillas sin cerrar")); start = false; continue; }
            if (start)
            {
                start = false;
                if (Header(cells) is { } header) { columns = header; continue; }
            }
            if (cells.All(string.IsNullOrWhiteSpace)) continue;
            if (rows.Count == MaxRows) throw new RuleException("file", $"El archivo tiene más de {MaxRows} filas");
            string Cell(int i) => columns[i] >= 0 && columns[i] < cells.Length ? cells[columns[i]].Trim() : "";
            rows.Add(Classify(line, new(Cell(0), Cell(1), Cell(2), Cell(3)), phones));
        }
        if (rows.Count == 0) throw new RuleException("file", "El archivo no tiene filas");
        return rows;
    }

    static ImportRow Classify(int line, CustomerInput c, HashSet<string> phones)
    {
        var rules = CustomerEndpoints.Validate(c).Error("phone", "El teléfono quedó en notación científica: en Excel, esa columna debe ser de texto", Scientific().IsMatch(c.Phone));
        ImportRow Row(ImportStatus s, string message) => new(line, c.Name, c.Phone, c.Email ?? "", c.Notes ?? "", s, message);
        // Como el legado, primero se mira el teléfono: si ya existe no se da de alta y no importa el resto de la fila.
        if (c.Phone != "" && phones.Contains(c.Phone)) return Row(ImportStatus.Existing, "Ya existe un cliente con ese telefono");
        if (rules.Messages.Any()) return Row(ImportStatus.Error, string.Join(". ", rules.Messages));
        phones.Add(c.Phone);   // un teléfono repetido en el archivo se da de alta una sola vez
        return Row(ImportStatus.New, "");
    }

    /// <summary>Si la primera fila tiene títulos, da la posición de cada columna; si no, null y se asume nombre, teléfono, email, observaciones.</summary>
    static int[]? Header(string[] cells)
    {
        var titles = cells.Select(c => new string([.. c.Normalize(NormalizationForm.FormD).Where(char.IsLetter)]).ToLowerInvariant()).ToArray();
        int Find(params string[] names) => Array.FindIndex(titles, names.Contains);
        int[] found = [Find("nombre", "nombreyapellido", "cliente"), Find("telefono", "tel", "celular"), Find("email", "mail", "correo"), Find("observaciones", "notas", "obs")];
        return found[0] >= 0 && found[1] >= 0 ? found : null;
    }

    // Excel en español guarda el CSV común en Windows-1252; «CSV UTF-8» lo guarda en UTF-8.
    static string Decode(byte[] file)
    {
        try { return new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(file).TrimStart('\uFEFF'); }
        catch (DecoderFallbackException) { return CodePagesEncodingProvider.Instance.GetEncoding(1252)!.GetString(file); }
    }
}
