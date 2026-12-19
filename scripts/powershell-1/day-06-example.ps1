<#
    Day 6 example: a pipeline, one step per line, explained.

    Question: which five processes are using the most memory right now,
    and how much, in MB?
#>

Get-Process |
    # Step 1: Get-Process hands over one object per running process.

    Sort-Object -Property WorkingSet -Descending |
    # Step 2: sort them by WorkingSet (memory in use, in bytes), biggest first.

    Select-Object -First 5 -Property Name, Id,
        @{ Name = 'MemoryMB'; Expression = { [math]::Round($_.WorkingSet / 1MB, 1) } }
    # Step 3: keep only the first five, and only three properties.
    # The third is "calculated": we make a new property, MemoryMB,
    # by dividing bytes by 1MB and rounding to one decimal place.
    # $_ means "the object currently going through the pipeline".

# Ending a line with | lets the pipeline continue on the next line,
# which makes long pipelines much easier to read.
