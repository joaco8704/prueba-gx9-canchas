namespace Canchas.Api.Platform;

/// <summary>Reglas Error() del legado que no se cumplieron, con su mensaje original, por campo.</summary>
public class RuleException(IReadOnlyDictionary<string, string[]> errors) : Exception(errors.First().Value[0])
{
    public RuleException(string field, string message) : this(new Dictionary<string, string[]> { [field] = [message] }) { }
    public IReadOnlyDictionary<string, string[]> Errors => errors;
}

public class NotFoundException(string message) : Exception(message);

/// <summary>La operación choca con el estado actual de los datos (código ya usado, registro modificado por otro).</summary>
public class ConflictException(string code, string message) : Exception(message) { public string Code => code; }

public class Rules
{
    readonly Dictionary<string, List<string>> errors = [];

    public Rules Error(string field, string message, bool when)
    {
        if (!when) return this;
        if (!errors.TryGetValue(field, out var list)) errors[field] = list = [];
        list.Add(message);
        return this;
    }

    // En el legado lo impide el formato del campo en pantalla.
    public Rules MaxLength(string field, string value, int max) => Error(field, $"Admite hasta {max} caracteres", value.Length > max);
    public Rules Range(string field, decimal value, decimal min, decimal max) => Error(field, $"Debe estar entre {min:0.##} y {max:0.##}", value < min || value > max);
    public Rules Decimals(string field, decimal value, int decimals) => Error(field, $"Admite hasta {decimals} decimales", decimal.Round(value, decimals) != value);

    public IEnumerable<string> Messages => errors.Values.SelectMany(m => m);

    public void Check()
    {
        if (errors.Count > 0) throw new RuleException(errors.ToDictionary(e => e.Key, e => e.Value.ToArray()));
    }
}
