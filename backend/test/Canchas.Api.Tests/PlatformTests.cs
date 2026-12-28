using Canchas.Api.Data;
using Canchas.Api.Platform;

namespace Canchas.Api.Tests;

public class PlatformTests
{
    [Theory]
    [InlineData(@"EMPRESA\jperez", "jperez")]
    [InlineData("jperez@empresa.local", "jperez")]
    [InlineData(@"EMPRESA\maximilianogonzalez", "maximilian")]
    public void User_is_stored_like_the_legacy(string identity, string expected) => Assert.Equal(expected, CurrentUser.Normalize(identity));

    [Fact]
    public void Missing_user_is_an_error() => Assert.Throws<InvalidOperationException>(() => CurrentUser.Normalize(null));

    [Fact]
    public void Real_database_is_rejected_outside_production()
    {
        Assert.Throws<InvalidOperationException>(() => DatabaseGuard.Check("Server=x;Database=canchas", isProduction: false));
        Assert.Equal("canchas_test", DatabaseGuard.Check("Server=x;Database=canchas_test", isProduction: false));
        Assert.Equal("canchas", DatabaseGuard.Check("Server=x;Database=canchas", isProduction: true));
    }

    [Theory]
    [InlineData(null, 50)] [InlineData(0, 1)] [InlineData(20, 20)] [InlineData(9999, 200)]
    public void Page_size_is_bounded(int? asked, int expected) => Assert.Equal(expected, Paging.Limit(asked));

    [Theory]
    [InlineData("###")] [InlineData("bm8tanNvbg")]
    public void Broken_cursor_is_rejected(string cursor) => Assert.Throws<InvalidCursorException>(() => Paging.Decode<int>(cursor));

    [Fact]
    public void Offset_paging_is_rejected() =>
        Assert.Throws<NotSupportedException>(() => Sql2008Guard.Check("SELECT 1 FROM RES001 ORDER BY ResNro OFFSET @p0 ROWS FETCH NEXT 5 ROWS ONLY"));
}
